import {WALL_SPECTACLES} from './wall-spectacles';
import type {ChannelLike} from './bridge';
import {normalizeViewerPlatform,normalizeViewerChannel} from './channel-choice';
import {isTikTokAudienceTrigger,isTriggerSound,type TriggerCue,type TriggerEffect,type TriggerPriority} from './overlay-triggers';
export type CueView='wall'|'chat'|'avatars'|'events';
export type CueKind='command'|'event'|'chorus';
export type CoordinatedCue=TriggerCue&{kind:CueKind};
type Scope={group:number;profile:string;rooms:readonly string[];view:CueView};
const effects=new Set(['pulse','confetti','glitch','spotlight','rain','holo-foil','ink-wash','bounce',...WALL_SPECTACLES]);
const kinds=new Set(['command','event','chorus']);
// Legacy v1 packets omit priority: use conservative kind defaults.
const wirePriority=(kind:unknown,p:unknown,key:unknown,room:unknown):TriggerPriority|null=>isTikTokAudienceTrigger(key)?(kind==='event'&&typeof room==='string'&&room.startsWith('tiktok:')&&p===2?2:null):kind==='event'?(p===undefined||p===3?3:null):kind==='chorus'?(p===undefined||p===2?2:null):kind==='command'?(p===undefined||p===1?1:p===2?2:null):null;
const validKey=(value:unknown):value is string=>typeof value==='string'&&/^(?:![a-z][a-z0-9_-]{0,23}|[a-z-]{1,40}(?::[A-Za-z0-9_-]{1,128})?)$/.test(value);
export function cueRoom(platform:unknown,channel:unknown):string|null{
  if(typeof platform!=='string')return null;
  const p=normalizeViewerPlatform(platform);
  const c=p&&normalizeViewerChannel(channel,p);
  return p&&c?p+':'+c:null;
}
export function cueIdentity(kind:CueKind,id:unknown):string|null{
  return typeof id==='string'&&id.trim()&&id.length<=256?kind+':'+id:null;
}
/** Same-origin, same browser storage partition only. Not an authentication
 * boundary against other scripts running on the origin. The sole configured
 * publisher calls this only after its trusted live trigger director authorizes. */
export function createChoreographyBus(scope:Scope,onCue:(cue:CoordinatedCue|null)=>void,Constructor: new(name:string)=>ChannelLike=BroadcastChannel,now=Date.now,stageScoped=false){
  const channelName='overlay-kit-cue-v1:'+JSON.stringify([scope.group,scope.profile]);
  const channel=new Constructor(channelName);
  const rooms=new Set(scope.rooms);
  const seen=new Map<string,number>();
  let timer:ReturnType<typeof setTimeout>|undefined,disposed=false,active=false,lastStart=-Infinity,lastCue=-Infinity,activePriority:TriggerPriority=1,deadline=-Infinity;
  function end(){
    if(timer!==undefined){clearTimeout(timer);timer=undefined;}
    deadline=-Infinity;activePriority=1;
    if(active){active=false;onCue(null);}
  }
  function remember(room:string,id:string,time:number){
    for(const [key,until] of seen)if(until<=time)seen.delete(key);
    const key=JSON.stringify([room,id]);
    if(seen.has(key))return false;
    seen.set(key,time+60000);
    if(seen.size>512)seen.delete(seen.keys().next().value!);
    return true;
  }
  channel.onmessage=event=>{
    if(disposed||scope.view==='wall')return;
    const p=event.data as Record<string,unknown>|null;
    if(stageScoped&&p?.type==='stage-cue-reset'){end();return;}
    if(!p||p.type!=='cue'||p.version!==1||typeof p.room!=='string'||!rooms.has(p.room)||
      typeof p.id!=='string'||!p.id.trim()||p.id.length>280||!kinds.has(p.kind as string)||!validKey(p.key)||
      !effects.has(p.effect as string)||(p.sound!==undefined&&!isTriggerSound(p.sound))||typeof p.startedAt!=='number'||!Number.isSafeInteger(p.startedAt)||
      typeof p.durationMs!=='number'||!Number.isSafeInteger(p.durationMs)||p.durationMs<2000||p.durationMs>12000)return;
    const priority=wirePriority(p.kind,p.priority,p.key,p.room);if(priority===null)return;
    const time=now(),remaining=p.startedAt+p.durationMs-time;
    if(p.startedAt>time+250||remaining<=0||p.startedAt<lastStart||!remember(p.room,p.id,time))return;
    if(active&&time>=deadline)end();
    if(active&&priority<activePriority)return;
    // Higher-priority celebrations must not be lost to the churn guard.
    if(time-lastCue<200&&(!active||priority<=activePriority))return;
    lastCue=time;lastStart=p.startedAt;
    end();active=true;activePriority=priority;deadline=p.startedAt+p.durationMs;
    const effect:TriggerEffect=scope.view==='chat'?'spotlight':scope.view==='avatars'?'confetti':'pulse';
    onCue({effect,label:p.key,key:p.key,durationMs:Math.min(p.durationMs,remaining),kind:p.kind as CueKind,...(p.priority!==undefined?{priority}:{}),...(isTriggerSound(p.sound)?{sound:p.sound}:{})});
    timer=setTimeout(end,remaining);
  };
  return {channelName,active:()=>active,
    publish(room:string,id:string,kind:CueKind,cue:TriggerCue){
      if(disposed||scope.view!=='wall'||!rooms.has(room)||!id||id.length>280||!kinds.has(kind)||
        !validKey(cue.key)||!effects.has(cue.effect)||wirePriority(kind,cue.priority,cue.key,room)===null||(cue.sound!==undefined&&!isTriggerSound(cue.sound))||!Number.isSafeInteger(cue.durationMs)||cue.durationMs<2000||cue.durationMs>12000)return false;
      const time=now();if(!remember(room,id,time))return false;
      try{channel.postMessage({type:'cue',version:1,room,id,kind,key:cue.key,effect:cue.effect,startedAt:time,durationMs:cue.durationMs,...(cue.priority!==undefined?{priority:cue.priority}:{}),...(cue.sound!==undefined?{sound:cue.sound}:{})});return true;}catch{return false;}
    },
    dispose(){if(disposed)return;disposed=true;end();seen.clear();channel.onmessage=null;channel.close();}
  };
}
