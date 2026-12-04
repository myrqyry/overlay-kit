import {speechSnippet} from './avatar-speech';
import {AVATAR_CELEBRATION_MS,type AvatarCelebrationKind} from './avatar-celebrations';
import {parseAvatarCommand,avatarCommandHandle,type AvatarAction} from './avatar-commands';
import {resolveAvatarSpecies,type AvatarSpecies,type AvatarSpeciesMode} from './avatar-species';
import {safeImageUrl} from './image-url';
import type { DisplayMessage } from './chatbus';

export type AvatarAccessory='crown'|'shield'|'gem'|'scarf';
/** Display evidence only; never infer authority from cosmetic art or labels. */
export function avatarIdentityAppearance(message:DisplayMessage):{accessory:AvatarAccessory|null;chatColor:string|null}{
  const roles=new Set((Array.isArray(message.user.roles)?message.user.roles:[]).filter(r=>typeof r==='string').slice(0,50).map(r=>r.toLowerCase()));
  const platform=message.platform?.toLowerCase();
  if(platform&&['twitch','kick','youtube','tiktok'].includes(platform)){
    for(const badge of (Array.isArray(message.user.badges)?message.user.badges:[]).slice(0,50)){
      if(badge.provider===platform&&typeof badge.id==='string')roles.add(badge.id.toLowerCase());
    }
  }
  const has=(...names:string[])=>names.some(name=>roles.has(name));
  const accessory=has('broadcaster','owner','streamer')?'crown':has('moderator','mod','lead_moderator')?'shield':has('vip')?'gem':has('subscriber','sub','founder','member','membership')?'scarf':null;
  const raw=message.user.color;
  let chatColor=typeof raw==='string'&&/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)?raw.toLowerCase():null;
  if(chatColor?.length===4)chatColor='#'+chatColor.slice(1).split('').map(c=>c+c).join('');
  return {accessory,chatColor};
}

export type AvatarDeparture={phase:'rest'|'walk';direction:-1|1;progress:number};
export type AvatarActivity = 'idle' | 'wander' | 'rest' | 'hop' | 'greet' | 'wave' | 'dance';
export interface ViewerAvatar {
  id: string; name: string; username: string; userId?: string; sourceId?:string; color: string;
  accessory:AvatarAccessory|null; chatColor:string|null; species:AvatarSpecies;
  command:AvatarAction|null;
  departure:AvatarDeparture|null;
  celebration:{kind:AvatarCelebrationKind;elapsedMs:number}|null;
  depth:number; // Stable normalized ground depth; independent of motion RNG.
  x: number; face: -1 | 1; hop: number; activity: AvatarActivity;
  thoughtKind:'emote'|'speech'|null;
  thought: string | null; thoughtUrl:string|null; thoughtId: string | null; thoughtUntil: number;
}
export interface AvatarWorldOptions {
  maxActive?: number;
  inactivityMinutes?:number;
  speechBubbles?:boolean;
  inactivityClock?:()=>number;
  commands?:boolean;
  commandClock?:()=>number;
  species?:AvatarSpeciesMode;
  activity?: 'calm' | 'playful';
}
interface Actor extends ViewerAvatar {
  speciesSeed:number;personalSpecies?:AvatarSpecies;personalSpeciesId?:string;
  celebrationStarted:number;
  lastActive:number;departureStarted:number;
  commandId:string|null;commandUntil:number;commandScope:string;commandHandle:string|null;
  seed: number; vx: number; vy: number; until: number; target: number;
}
const palette = ['#9fd9c7','#e7afba','#e9cf9d','#b8abe2','#b6d8ef','#daa8cb'];
const clamp = (x:number,min:number,max:number) => Math.max(min,Math.min(max,x));
function hash(value:string) {
  let h=2166136261;
  for(let i=0;i<value.length;i++)h=Math.imul(h^value.charCodeAt(i),16777619);
  return h>>>0;
}
function rand(actor:Actor):number {
  actor.seed = (Math.imul(actor.seed,1664525)+1013904223)>>>0;
  return actor.seed / 4294967296;
}
function identity(message:DisplayMessage) {
  const name=(message.user.name||'').trim().slice(0,48);
  const username=(message.user.username||name).trim().toLowerCase().slice(0,48);
  const userId=message.user.id?.trim();
  if(!name||(!username&&!userId))return null;
  const id=[message.platform||'unknown',message.channelName||'default',userId?('id:'+userId):('name:'+username)].join(':');
  return {id,name,username,userId,sourceId:message.sourceId};
}
export function createAvatarWorld(options:AvatarWorldOptions={}) {
  const actors=new Map<string,Actor>();
  const seen=new Map<string,string>();
  const cooldowns=new Map<string,number>();
  let commands=options.commands===true,speechBubbles=options.speechBubbles===true;
  function clearThought(actor:Actor){actor.thought=null;actor.thoughtKind=null;actor.thoughtUrl=null;actor.thoughtId=null;actor.thoughtUntil=0;}
  const commandClock=options.commandClock??(()=>performance.now());
  const inactivityClock=options.inactivityClock??(()=>performance.now());
  const ttl=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)?clamp(n,0,60)*60000:0;
  let inactivityMs=ttl(options.inactivityMinutes);
  function cancelDeparture(actor:Actor){
    if(!actor.departure)return;
    actor.departure=null;actor.activity='idle';actor.until=time+300;actor.vx=0;
  }
  const commandScope=(message:DisplayMessage)=>JSON.stringify([message.platform??'',message.channelName??'',message.sourceId??'']);
  function endCelebration(actor:Actor){
    if(!actor.celebration)return;
    actor.celebration=null;actor.activity='idle';actor.until=time+300;actor.vx=0;
  }
  function endCommand(actor:Actor){
    if(!actor.command)return;
    actor.command=null;actor.commandId=null;actor.commandUntil=0;actor.activity='idle';actor.vx=0;actor.until=time+300;
  }
  const chosenSpecies=(actor:Pick<Actor,'speciesSeed'|'personalSpecies'>)=>species==='mixed'&&commands&&actor.personalSpecies?actor.personalSpecies:resolveAvatarSpecies(species,actor.speciesSeed);
  let max=clamp(Math.floor(options.maxActive??24),1,80);
  let activity=options.activity??'calm',species=options.species??'bunny';
  let time=0, disposed=false;
  function choose(actor:Actor) {
    const chance=rand(actor), playful=activity==='playful';
    if(chance < (playful?.18:.33)) {
      actor.activity='rest'; actor.vx=0;
    } else if(chance < (playful?.38:.48)) {
      actor.activity='hop'; actor.vy=.44; actor.vx=(rand(actor)-.5)*.11;
    } else if(chance < (playful?.64:.61) && actors.size>1) {
      const neighbor=[...actors.values()].filter(other=>other!==actor&&!other.departure)
        .sort((a,b)=>Math.abs(a.x-actor.x)-Math.abs(b.x-actor.x))[0];
      if(neighbor){actor.activity='greet'; actor.target=clamp(neighbor.x+(actor.x<neighbor.x?-.055:.055),.05,.95);}
      else{actor.activity='idle';actor.vx=0;}
    } else {
      actor.activity='wander'; actor.target=.06+rand(actor)*.88;
    }
    actor.until=time+(playful?700:1000)+rand(actor)*(playful?1400:2600);
  }
  function receive(message:DisplayMessage,allowCommands=true,allowSpeech=true) {
    if(disposed||!message.id||seen.has(message.id))return;
    const viewer=identity(message);
    if(!viewer)return;
    seen.set(message.id,viewer.id);
    if(seen.size>512)seen.delete(seen.keys().next().value!);
    const command=commands?parseAvatarCommand(message):null;
    let target:Actor|undefined,commandNow=0;
    if(command){
      commandNow=commandClock();
      if(!allowCommands||!Number.isFinite(commandNow)||commandNow<(cooldowns.get(viewer.id)??-Infinity))return;
      if(command.kind==='species'&&species!=='mixed')return;
      if(command.kind==='greet'){
        const matches=[...actors.values()].filter(a=>a.id!==viewer.id&&!a.departure&&a.commandScope===commandScope(message)&&a.commandHandle===command.target);
        if(matches.length!==1)return;
        target=matches[0];
        // Do not evict the target when admitting a new sender into a full scene.
        if(!actors.has(viewer.id)&&actors.size>=max&&actors.keys().next().value===target?.id)return;
      }
    }
    const presentation=avatarIdentityAppearance(message);
    const receivedAt=inactivityClock();
    let actor=actors.get(viewer.id);
    if(!actor) {
      if(actors.size>=max)actors.delete(actors.keys().next().value!);
      const seed=hash(viewer.id);
      const speciesSeed=hash('species:'+viewer.id);
      actor={...viewer,...presentation,command:null,departure:null,departureStarted:0,lastActive:receivedAt,celebration:null,celebrationStarted:0,commandId:null,commandUntil:0,commandScope:commandScope(message),commandHandle:avatarCommandHandle(message.user.username),speciesSeed,species:resolveAvatarSpecies(species,speciesSeed),color:palette[seed%palette.length]!,depth:hash('depth:'+viewer.id)/4294967295,x:.08+(seed%831)/1000*.84,
        face:1,hop:0,activity:'idle',thoughtKind:null,thought:null,thoughtUrl:null,thoughtId:null,thoughtUntil:0,
        seed,vx:0,vy:0,until:time+300+(seed%1100),target:.5};
      actors.set(viewer.id,actor);
    } else {
      cancelDeparture(actor);actor.lastActive=receivedAt;
      actor.name=viewer.name;
      actor.commandScope=commandScope(message);actor.commandHandle=avatarCommandHandle(message.user.username);
      actor.accessory=presentation.accessory;actor.chatColor=presentation.chatColor;
      // Recently active avatars remain present when the scene fills.
      actors.delete(viewer.id); actors.set(viewer.id,actor);
    }
    if(command){
      cooldowns.delete(viewer.id);
      if(cooldowns.size>=512)cooldowns.delete(cooldowns.keys().next().value!);
      cooldowns.set(viewer.id,commandNow+5000);
      if(command.kind==='species'){actor.personalSpecies=command.species;actor.personalSpeciesId=message.id;actor.species=chosenSpecies(actor);return;}
      endCelebration(actor);
      actor.command=command.kind;actor.commandId=message.id;
      const duration=command.kind==='sleep'?3500:command.kind==='dance'?2500:command.kind==='greet'?2500:command.kind==='wave'?1500:850;
      actor.commandUntil=time+duration;actor.until=actor.commandUntil;
      actor.vx=0;
      if(command.kind==='jump'){actor.activity='hop';if(actor.hop===0)actor.vy=.46;}
      else if(command.kind==='sleep'){actor.activity='rest';}
      else if(command.kind==='greet'&&target){
        actor.activity='greet';actor.target=clamp(target.x+(actor.x<target.x?-.06:.06),.04,.96);
        actor.face=actor.target>=actor.x?1:-1;
      }else if(command.kind==='wave'||command.kind==='dance')actor.activity=command.kind;
      return;
    }
    const emote=message.parts.find(p=>p.type==='emote');
    if(emote?.type==='emote'){
      actor.thoughtKind='emote';actor.thought=emote.emote.code.slice(0,24);
      actor.thoughtUrl=typeof emote.emote.url==='string'&&emote.emote.url.trim()&&emote.emote.url.length<=2048?safeImageUrl(emote.emote.url)??null:null;
      actor.thoughtId=message.id;
      actor.thoughtUntil=time+2500;
      if(!actor.command&&!actor.celebration){actor.activity='hop'; actor.vy=.46;actor.until=time+850;}
    } else {
      const snippet=speechBubbles&&allowSpeech?speechSnippet(message):null;
      if(snippet){actor.thoughtKind='speech';actor.thought=snippet;actor.thoughtUrl=null;actor.thoughtId=message.id;actor.thoughtUntil=time+4000;}
      if(actor.command||actor.celebration)return;
      actor.activity='greet';
      const others=[...actors.values()].filter(other=>other!==actor&&!other.departure);
      if(others.length){
        const neighbor=others.reduce((a,b)=>Math.abs(a.x-actor!.x)<Math.abs(b.x-actor!.x)?a:b);
        actor.target=clamp(neighbor.x+(actor.x<neighbor.x?-.06:.06),.04,.96);
      }else actor.target=clamp(actor.x+(rand(actor)-.5)*.3,.04,.96);
      actor.until=time+1200;
    }
  }
  function step(deltaMs:number) {
    if(disposed||!Number.isFinite(deltaMs)||deltaMs<=0)return;
    const dt=Math.min(deltaMs,50)/1000;
    time+=dt*1000;
    const ageNow=inactivityMs?inactivityClock():0;
    for(const actor of actors.values()) {
      if(inactivityMs&&!actor.departure&&!actor.command&&Number.isFinite(ageNow)&&ageNow-actor.lastActive>=inactivityMs){
        endCelebration(actor);
        actor.departure={phase:'rest',direction:actor.x<.5?-1:1,progress:0};
        actor.departureStarted=time;actor.activity='rest';actor.vx=0;
        clearThought(actor);
      }
      if(actor.departure){
        const elapsed=time-actor.departureStarted;
        if(elapsed>=3000){actors.delete(actor.id);continue;}
        if(elapsed>=1200){
          actor.departure.phase='walk';actor.departure.progress=(elapsed-1200)/1800;
          actor.face=actor.departure.direction;actor.activity='wander';
        }
      }
      if(time>=actor.thoughtUntil){clearThought(actor);}
      if(actor.command&&time>=actor.commandUntil)endCommand(actor);
      if(actor.celebration){
        const elapsed=time-actor.celebrationStarted;
        if(elapsed>=AVATAR_CELEBRATION_MS)endCelebration(actor);
        else {actor.celebration.elapsedMs=elapsed;if(actor.activity==='idle')actor.activity='wave';}
      }
      if(!actor.departure&&!actor.command&&!actor.celebration&&time>=actor.until)choose(actor);
      if(!actor.departure&&(actor.activity==='wander'||actor.activity==='greet')) {
        const dx=actor.target-actor.x;
        if(Math.abs(dx)<.008){actor.activity=actor.command==='greet'?'wave':'idle';actor.vx=0;}
        else {actor.face=dx>0?1:-1;actor.vx=clamp(dx*1.5,-.095,.095)*(activity==='playful'?1.6:1);
          actor.x=clamp(actor.x+actor.vx*dt,.03,.97);}
      } else actor.vx*=.8;
      if(actor.activity==='hop'&&actor.hop===0&&actor.vy===0)actor.vy=.42;
      if(actor.hop>0||actor.vy!==0){
        // Positive height and velocity mean upward motion; gravity reduces velocity.
        actor.hop+=actor.vy*dt;
        actor.vy-=1.65*dt;
        if(actor.hop<=0){
          actor.hop=0; actor.vy=0;
          // A completed hop must not relaunch itself every frame.
          if(actor.activity==='hop')actor.activity='idle';
        }
      }
    }
    // Gentle crowd spacing so characters can meet without piling up.
    const list=[...actors.values()].filter(actor=>!actor.departure);
    for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
      const a=list[i]!,b=list[j]!,dx=b.x-a.x;
      if(Math.abs(dx)<.029){
        const shift=(.029-Math.abs(dx))*.025;
        const direction=dx===0?(a.seed<b.seed?1:-1):Math.sign(dx);
        a.x=clamp(a.x-direction*shift,.02,.98);
        b.x=clamp(b.x+direction*shift,.02,.98);
      }
    }
  }
  return {
    receive,
    step,
    celebrate(){if(disposed)return;for(const actor of actors.values()){if(actor.command||actor.celebration||actor.departure)continue;actor.activity='hop';actor.vy=.46;actor.until=time+850;}},
    celebrateSocial(kind:AvatarCelebrationKind){
      if(disposed||[...actors.values()].some(actor=>actor.celebration))return false;
      let started=false;
      for(const actor of actors.values()){
        if(actor.command||actor.departure)continue;
        actor.celebration={kind,elapsedMs:0};actor.celebrationStarted=time;
        actor.hop=0;actor.vy=.46;actor.vx=0;actor.activity='hop';actor.until=time+AVATAR_CELEBRATION_MS;started=true;
      }
      return started;
    },
    cancelCelebration(){for(const actor of actors.values())endCelebration(actor);},
    get size(){return actors.size;},
    snapshot:():ViewerAvatar[]=>[...actors.values()].map(({id,name,username,userId,sourceId,color,accessory,chatColor,species,command,departure,celebration,depth,x,face,hop,activity,thoughtKind,thought,thoughtUrl,thoughtId,thoughtUntil})=>
      ({id,name,username,userId,sourceId,color,accessory,chatColor,species,command,departure:departure?{...departure}:null,celebration:celebration?{...celebration}:null,depth,x,face,hop,activity,thoughtKind,thought,thoughtUrl,thoughtId,thoughtUntil})),
    removeMessage(id:string){
      let changed=false;
      // Active content remains directly addressable even when the bounded
      // recent-message map has lost its original admission entry.
      for(const current of actors.values()){
        if(current.commandId===id){endCommand(current);changed=true;}
        if(current.personalSpeciesId===id){delete current.personalSpecies;delete current.personalSpeciesId;current.species=chosenSpecies(current);changed=true;}
        if(current.thoughtId===id){clearThought(current);changed=true;}
      }
      // Refresh the deletion tombstone, including an ID evicted by churn.
      if(id){seen.delete(id);seen.set(id,'');if(seen.size>512)seen.delete(seen.keys().next().value!);}
      return changed;
    },
    removeUser(target:{sourceId?:string;userId?:string;username?:string}){
      if(!target.userId&&!target.username)return;
      for(const [id,actor] of actors){
        if(target.sourceId&&actor.sourceId!==target.sourceId)continue;
        if(target.userId&&target.userId===actor.userId||target.username&&target.username.toLowerCase()===actor.username)
          actors.delete(id);
      }
    },
    removeSource(sourceId:string){
      for(const [id,actor] of actors)if(actor.sourceId===sourceId)actors.delete(id);
    },
    configure(patch:AvatarWorldOptions){
      if(patch.maxActive!==undefined){
        max=clamp(Math.floor(patch.maxActive),1,80);
        while(actors.size>max)actors.delete(actors.keys().next().value!);
      }
      if(patch.activity!==undefined)activity=patch.activity;
      if(patch.speechBubbles!==undefined){speechBubbles=patch.speechBubbles;if(!speechBubbles)for(const actor of actors.values())if(actor.thoughtKind==='speech')clearThought(actor);}
      if(patch.inactivityMinutes!==undefined){
        inactivityMs=ttl(patch.inactivityMinutes);
        const now=inactivityClock();
        for(const actor of actors.values())if(actor.departure&&(!inactivityMs||now-actor.lastActive<inactivityMs))cancelDeparture(actor);
      }
      if(patch.commands!==undefined&&patch.commands!==commands){
        commands=patch.commands;
        if(!commands)for(const actor of actors.values()){endCommand(actor);delete actor.personalSpecies;delete actor.personalSpeciesId;actor.species=chosenSpecies(actor);}
      }
      if(patch.species!==undefined&&patch.species!==species){species=patch.species;for(const actor of actors.values())actor.species=chosenSpecies(actor);}
    },
    clear(){actors.clear();seen.clear();cooldowns.clear();time=0;},
    dispose(){disposed=true;actors.clear();seen.clear();cooldowns.clear();},
  };
}
