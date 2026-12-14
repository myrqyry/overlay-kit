import {normalizeFormationText} from './wall-spectacle-formations';
import {WALL_SPECTACLES,isWallSpectacle,supportsTriggerArtwork,type WallSpectacle} from './wall-spectacles';
import {messageParticleArtwork,signalParticleArtwork,particleUrls} from './trigger-artwork';
import type {EmoteSafety} from './emote-safety';
import {findColorway} from './colorway';
import type {BuiltinChatStyle} from './style-packs';
import {EVENT_SOUNDS,type EventSound} from './event-chimes';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import type {DisplayMessage} from './chatbus';
import type {EmoteChorusCue} from './emote-chorus';

export type TriggerView='wall'|'chat';
export type TriggerEffect=
  'pulse'|'confetti'|'glitch'|'spotlight'|'rain'|
  'holo-foil'|'ink-wash'|'bounce'|'morph'|WallSpectacle;
export type TriggerAccess='mods'|'broadcaster'|'any'|'vip'|'subs';
export type TriggerSound=Exclude<EventSound,'auto'>;
export const isTriggerSound=(v:unknown):v is TriggerSound=>typeof v==='string'&&v!=='auto'&&EVENT_SOUNDS.includes(v as EventSound);
export interface TriggerAppearance {chatStyle?:BuiltinChatStyle;palette?:string;}
export const isTriggerChatStyle=(v:unknown):v is BuiltinChatStyle=>v==='plain'||v==='paper'||v==='phosphor';
export const isTriggerPalette=(v:unknown):v is string=>v==='original'||!!findColorway(v);
export interface TriggerRule extends TriggerAppearance {
  kind:'command'|'event';
  key:string;
  effect:TriggerEffect;
  access:TriggerAccess;
  durationMs:number;
  minCount?:number;
  cooldownMs?:number;
  emoteParticles?:true;
  sound?:TriggerSound;
}
export type TriggerPriority=1|2|3;
export const TIKTOK_AUDIENCE_TRIGGERS=['tiktok-like','tiktok-share','tiktok-join'] as const;
export const isTikTokAudienceTrigger=(key:unknown):boolean=>TIKTOK_AUDIENCE_TRIGGERS.some(k=>k===key);
export const rulePriority=(rule:TriggerRule):TriggerPriority=>rule.kind==='event'?(rule.key==='chorus'||isTikTokAudienceTrigger(rule.key)?2:3):(rule.access==='mods'||rule.access==='broadcaster'?2:1);
export interface TriggerCue extends TriggerAppearance {
  priority?:TriggerPriority;
  effect:TriggerEffect;
  label:string;
  key:string;
  durationMs:number;
  sound?:TriggerSound;
  artwork?:readonly string[];
  formationText?:string;
}
const EVENTS=new Set(['follow','raid','subscription','gift-subscription','cheer','donation','reward-redemption','shoutout','ad-break','stream-online','stream-offline',...TIKTOK_AUDIENCE_TRIGGERS]);
const EFFECTS=new Set<TriggerEffect>(['pulse','confetti','glitch','spotlight','rain','holo-foil','ink-wash','bounce',...WALL_SPECTACLES]);
const WALL_ONLY=new Set<TriggerEffect>(['holo-foil','ink-wash','bounce',...WALL_SPECTACLES]);
export const MAX_TRIGGER_RULES=24;
export const MAX_TRIGGER_COOLDOWN_SECONDS=600;
const roleAllowed=(message:DisplayMessage,access:TriggerAccess)=>{
  if(access==='any')return true;
  const roles=Array.isArray(message.user.roles)?message.user.roles.filter(role=>typeof role==='string').map(role=>role.toLowerCase()):[];
  const isBroadcaster=roles.some(role=>['broadcaster','owner','streamer'].includes(role));
  const staff=roles.some(role=>['moderator','mod','lead_moderator'].includes(role));
  return isBroadcaster||(access!=='broadcaster'&&staff)||(access==='vip'&&roles.includes('vip'))||(access==='subs'&&roles.some(role=>['subscriber','sub','founder','member','membership'].includes(role)));
};
const sourceOfMessage=(message:DisplayMessage)=>
  message.sourceId??(message.platform??'unknown')+':'+(message.channelName??'unknown');
const sourceOfSignal=(signal:SocialSignalV1)=>
  signal.source.platform+':'+(signal.source.channelId??signal.source.channelName??'unknown');
const labelSafe=(value:string|undefined)=>
  (value??'').replace(/[\u0000-\u001F\u007F]/g,'').trim().slice(0,32);
const lineFor=(rule:TriggerRule):string=>
  (rule.key==='chorus'?'chorus:'+rule.minCount:rule.key+(rule.minCount!==undefined?' >= '+rule.minCount:''))+' -> '+(rule.chatStyle?'style:'+rule.chatStyle:rule.palette?'palette:'+rule.palette:rule.effect)+
  (rule.kind==='command'?' @'+rule.access:'')+
  (rule.cooldownMs!==undefined?' cd:'+rule.cooldownMs/1000+'s':'')+
  (rule.sound!==undefined?' sound:'+rule.sound:'')+
  (rule.emoteParticles?' art:emotes':'')+
  ' '+Math.floor(rule.durationMs/1000)+'s';

export function parseTriggerRules(input:unknown,view:TriggerView):{rules:TriggerRule[];errors:string[]} {
  const rules:TriggerRule[]=[];
  const errors:string[]=[];
  if(typeof input!=='string'||!input.trim())return {rules,errors};
  if(input.length>2500)return {rules,errors:['Maximum 2500 characters']};
  const lines=input.split(/\r?\n/);
  for(let i=0;i<lines.length;i++){
    const line=lines[i]!.trim();
    if(!line||line.startsWith('#'))continue;
    if(rules.length===MAX_TRIGGER_RULES){errors.push('Line '+(i+1)+': maximum '+MAX_TRIGGER_RULES+' rules');break;}
    const parts=/^(![a-z][a-z0-9_-]{0,23}|reward-redemption:[A-Za-z0-9_-]{1,128}|chorus:\d{1,2}|[a-z-]+)(?:\s*>=\s*(\d{1,9}))?\s*->\s*([a-z-]+(?::[A-Za-z0-9_-]{1,128})?)(?:\s+(.+))?$/i.exec(line);
    if(!parts){errors.push('Line '+(i+1)+': invalid syntax');continue;}
    const rawKey=parts[1]!,chorusMatch=/^chorus:(\d{1,2})$/i.exec(rawKey),key=chorusMatch?'chorus':rawKey.toLowerCase().startsWith('reward-redemption:')?'reward-redemption:'+rawKey.slice('reward-redemption:'.length):rawKey.toLowerCase();
    const action=parts[3]!,prefix=action.split(':',1)[0]!.toLowerCase(),value=action.slice(prefix.length+1);
    const chatStyle=prefix==='style'&&view==='chat'&&isTriggerChatStyle(value.toLowerCase())?value.toLowerCase() as BuiltinChatStyle:undefined;
    const palette=prefix==='palette'&&isTriggerPalette(value)?value:undefined;
    const effect:TriggerEffect=chatStyle||palette?'morph':action.toLowerCase() as TriggerEffect;
    const kind=key.startsWith('!')?'command':'event',minCount=chorusMatch?Number(chorusMatch[1]):parts[2]===undefined?(key==='chorus'?3:undefined):Number(parts[2]);
    if((key==='chorus'&&(minCount===undefined||minCount<2||minCount>20||(chorusMatch&&parts[2]!==undefined)))||(kind==='event'&&key!=='chorus'&&!EVENTS.has(key)&&!key.startsWith('reward-redemption:'))||(!EFFECTS.has(effect)&&!chatStyle&&!palette)||(view==='chat'&&WALL_ONLY.has(effect))||
      (minCount!==undefined&&(!['cheer','raid','gift-subscription','donation','chorus','tiktok-like'].includes(key)||minCount<1))){
      errors.push('Line '+(i+1)+': unsupported event, effect, or threshold');continue;
    }
    let access:TriggerAccess='mods',durationMs=6000,cooldownMs:number|undefined,sound:TriggerSound|undefined,emoteParticles=false;
    let diagnostic='';
    const used=new Set<string>();
    for(const token of (parts[4]??'').toLowerCase().split(/\s+/).filter(Boolean)){
      let clause:string;
      if(token.startsWith('@')){
        clause='access';
        if(kind!=='command'){diagnostic='role gates apply only to commands';break;}
        if(!/^@(mods|broadcaster|any|vip|subs?)$/.test(token)){diagnostic='unknown role gate "'+token+'"';break;}
        access=(token==='@sub'?'subs':token.slice(1)) as TriggerAccess;
      }
      else if(token.startsWith('cd:')){
        clause='cooldown';
        cooldownMs=/^cd:\d{1,3}s$/.test(token)?Number(token.slice(3,-1))*1000:0;
        if(cooldownMs<1000||cooldownMs>MAX_TRIGGER_COOLDOWN_SECONDS*1000){diagnostic='cooldown must be 1–'+MAX_TRIGGER_COOLDOWN_SECONDS+' seconds (cd:Ns)';break;}
      }
      else if(token.startsWith('art:')){
        clause='artwork';
        if(token!=='art:emotes'||!supportsTriggerArtwork(effect)){diagnostic='art:emotes requires a particle effect';break;}
        emoteParticles=true;
      }
      else if(token.startsWith('sound:')||token.startsWith('chime:')){
        clause='sound';const name=token.slice(6);
        if(!isTriggerSound(name)){diagnostic='unknown chime "'+name.slice(0,64)+'"';break;}
        sound=name;
      }
      else if(/^\d{1,2}s$/.test(token)){
        clause='duration';durationMs=Number(token.slice(0,-1))*1000;
        if(durationMs<2000||durationMs>12000){diagnostic='duration must be 2–12 seconds';break;}
      }
      else{diagnostic='unknown clause "'+token.slice(0,64)+'"';break;}
      if(used.has(clause)){diagnostic='repeated '+clause+' clause';break;}used.add(clause);
    }
    if(diagnostic){errors.push('Line '+(i+1)+': '+diagnostic);continue;}
    rules.push({kind,key,effect,access,durationMs,...(emoteParticles?{emoteParticles:true as const}:{}),...(chatStyle?{chatStyle}:{}),...(palette?{palette}:{}),...(minCount!==undefined?{minCount}:{}),...(cooldownMs!==undefined?{cooldownMs}:{}),...(sound!==undefined?{sound}:{})});
  }
  // Canonical defaults and spacing can expand a compact draft. Never save a
  // rule set that the same parser cannot reopen within its input budget.
  if(rules.map(lineFor).join('\n').length>2500)return {rules:[],errors:[...errors,'Saved rules exceed 2500 characters']};
  return {rules,errors};
}
/** Opt-in examples; no real chat effects run until a user loads/saves them. */
export const starterTriggerRules=(view:TriggerView):string=>view==='wall'
  ? '!hype -> confetti @mods 6s\nraid -> spotlight 8s\nsubscription -> holo-foil 7s\n!bounce -> bounce @mods 6s'
  : '!hype -> confetti @mods 6s\nraid -> spotlight 8s\n!glitch -> glitch @mods 7s\nsubscription -> pulse 5s';

export const serializeTriggerRules=(input:unknown,view:TriggerView):string=>
  parseTriggerRules(input,view).rules.map(lineFor).join('\n');

export const chorusThresholds=(text:unknown,view:TriggerView):number[]=>[...new Set(parseTriggerRules(text,view).rules.filter(r=>r.key==='chorus').map(r=>r.minCount!))].sort((a,b)=>a-b);

export function createTriggerDirector(
  view:TriggerView,
  text='',
  hooks:{onChange?:(cue:TriggerCue|null)=>void;now?:()=>number}={},
) {
  let rules=parseTriggerRules(text,view).rules;
  const now=hooks.now??Date.now;
  const seen=new Set<string>();
  const seenOrder:string[]=[];
  const lastFired=new Map<string,number>();
  // Only admitted, non-replayed, safety-filtered artwork; short-lived and
  // room-scoped. Moderation, disconnect, filter changes and clear revoke it.
  const recentArtwork=new Map<string,{urls:string[];at:number}>();
  const artworkFor=(message:DisplayMessage,mode:EmoteSafety,allowRecent:boolean)=>{
    const own=messageParticleArtwork(message,mode),scope=sourceOfMessage(message);
    const previous=recentArtwork.get(scope);
    return own.length||!allowRecent?own:previous&&now()-previous.at<60000?previous.urls:[];
  };
  let cue:TriggerCue|null=null,deadline=-Infinity;
  let timeout:ReturnType<typeof setTimeout>|null=null;
  let disposed=false;
  const remember=(key:string)=>{
    if(seen.has(key))return false;
    seen.add(key);seenOrder.push(key);
    if(seenOrder.length>512)seen.delete(seenOrder.shift()!);
    return true;
  };
  const end=()=>{
    if(timeout!==null){clearTimeout(timeout);timeout=null;}
    deadline=-Infinity;
    if(cue){cue=null;hooks.onChange?.(null);}
  };
  const activate=(rule:TriggerRule,scope:string,label:string,artwork?:()=>string[],formationText?:string)=>{
    const timestamp=now(),priority=rulePriority(rule);
    if(cue&&timestamp>=deadline)end();
    if(cue&&priority<(cue.priority??1))return false;
    const key=JSON.stringify([scope,rule.key,rule.minCount??null]);
    const last=lastFired.get(key);
    if(last!==undefined && timestamp-last<(rule.cooldownMs??Math.max(2500,rule.durationMs/2)))return false;
    lastFired.set(key,timestamp);
    if(lastFired.size>256)lastFired.delete(lastFired.keys().next().value!);
    end();
    const images=rule.emoteParticles?artwork?.():undefined;
    cue={priority,...(formationText?{formationText}:{}),...(images?.length?{artwork:Object.freeze(images)}:{}),effect:rule.effect,label:labelSafe(label),key:rule.key,durationMs:rule.durationMs,...(rule.chatStyle?{chatStyle:rule.chatStyle}:{}),...(rule.palette?{palette:rule.palette}:{}),...(rule.sound!==undefined?{sound:rule.sound}:{})};
    deadline=timestamp+rule.durationMs;
    hooks.onChange?.({...cue});
    timeout=setTimeout(end,rule.durationMs);
    return true;
  };
  return {
    receiveMessage(message:DisplayMessage,mode?:EmoteSafety){
      if(disposed||!message?.id)return false;
      if(view==='wall'&&mode!==undefined&&rules.some(r=>r.emoteParticles&&isWallSpectacle(r.effect))){
        const own=messageParticleArtwork(message,mode);
        if(own.length){
          const scope=sourceOfMessage(message),previous=recentArtwork.get(scope);
          recentArtwork.delete(scope);
          recentArtwork.set(scope,{urls:particleUrls([...own,...(previous&&now()-previous.at<60000?previous.urls:[])]),at:now()});
          if(recentArtwork.size>16)recentArtwork.delete(recentArtwork.keys().next().value!);
        }
      }
      // Commands must start in the first actual text fragment, not a mention,
      // emote code, quoted substring or other reconstructed content.
      const first=message.parts[0];
      if(first?.type!=='text')return false;
      const text=first.text.trimStart();
      const command=/^(![a-z][a-z0-9_-]{0,23})(?=\s|$)/i.exec(text)?.[1]?.toLowerCase();
      if(!command)return false;
      const rule=rules.find(r=>r.kind==='command'&&r.key===command);
      if(!rule||!roleAllowed(message,rule.access))return false;
      const argument=rule.effect==='text'?text.slice(command.length).trim():undefined;
      const formationText=argument===undefined?undefined:normalizeFormationText(argument||'GG');
      if(argument!==undefined&&!formationText)return false;
      if(!remember('chat:'+sourceOfMessage(message)+':'+message.id))return false;
      return activate(rule,sourceOfMessage(message),command+' · '+message.user.name,mode===undefined?undefined:()=>artworkFor(message,mode,isWallSpectacle(rule.effect)),formationText);
    },
    receiveSignal(signal:SocialSignalV1,mode?:EmoteSafety){
      if(disposed||signal?.schemaVersion!==1||signal.producer!=='chatbus'||
        !signal.source||signal.source.origin==='replay'||!signal.event||
        !Number.isSafeInteger(signal.event.occurredAtMs))return false;
      if(String(signal.event.type)==='chorus'||isTikTokAudienceTrigger(signal.event.type))return false;
      const specific=signal.event.type==='reward-redemption'&&typeof signal.reward?.id==='string'?'reward-redemption:'+signal.reward.id:null;
      const audience=signal.source.platform==='tiktok'&&signal.event.type==='system'&&(!signal.actor||signal.actor.platform==='tiktok')&&(signal.source.origin==='live'||signal.source.origin==='test')?signal.tiktokAudience:undefined;
      const audienceKey=audience?.kind==='like'&&Number.isSafeInteger(audience.count)&&audience.count>0?'tiktok-like':audience?.kind==='share'?'tiktok-share':audience?.kind==='join'?'tiktok-join':undefined;
      const count=audienceKey==='tiktok-like'&&audience?.kind==='like'?audience.count:signal.event.type==='cheer'&&signal.source.platform==='twitch'?signal.measurements?.bits
        :signal.event.type==='raid'||signal.event.type==='gift-subscription'?signal.measurements?.count
        :signal.event.type==='donation'&&signal.source.platform==='kick'?signal.kickGift?.amount:undefined;
      const known=typeof count==='number'&&Number.isSafeInteger(count)&&count>0?count:0;
      const select=(key:string)=>{
        let best:TriggerRule|undefined;
        for(const r of rules)if(r.kind==='event'&&r.key===key&&(r.minCount===undefined||known>=r.minCount)&&(!best||(r.minCount??0)>(best.minCount??0)))best=r;
        return best;
      };
      const rule=(specific?select(specific):undefined)??select(audienceKey??signal.event.type);
      if(!rule)return false;
      const scope=sourceOfSignal(signal);
      // Chatbus event IDs are optional: use origin occurrence + actor as a
      // stable fallback without relying on reconnect-specific receipt times.
      const eventKey=signal.event.id?.trim().slice(0,180) ||
        JSON.stringify([signal.event.type,signal.event.occurredAtMs,
          (signal.actor?.id??signal.actor?.username??'').slice(0,100),
          signal.upstreamBatchId?.slice(0,100)??'']);
      if(!remember('event:'+scope+':'+signal.event.type+':'+eventKey))return false;
      return activate(rule,scope,rule.key+' · '+(signal.actor?.displayName??signal.actor?.username??'channel'),mode===undefined||signal.source.origin!=='live'?undefined:()=>signalParticleArtwork(signal,mode));
    },
    receiveChorus(observation:EmoteChorusCue,mode:EmoteSafety){
      if(disposed||!observation.message?.id||!Number.isSafeInteger(observation.participants)||observation.participants<2||observation.participants>20||!Array.isArray(observation.thresholds))return false;
      const message=observation.message;
      let best:TriggerRule|undefined;
      for(const r of rules)if(r.key==='chorus'&&r.minCount!==undefined&&r.minCount<=observation.participants&&observation.thresholds.includes(r.minCount)&&(!best||r.minCount>best.minCount!))best=r;
      if(!best||!remember('chorus:'+sourceOfMessage(message)+':'+message.id))return false;
      return activate(best,sourceOfMessage(message),'chorus · '+observation.participants+' viewers',()=>messageParticleArtwork({...message,parts:[{type:'emote',emote:observation.art}]},mode));
    },
    cancelChorus(){if(cue?.key==='chorus')end();},
    active:()=>{if(cue&&now()>=deadline)end();return cue?{...cue}:null;},
    cancelArtwork(){recentArtwork.clear();if(cue?.artwork?.length||cue?.effect==='text')end();},
    configure(next:string){if(disposed)return;rules=parseTriggerRules(next,view).rules;end();lastFired.clear();recentArtwork.clear();},
    clear(){end();seen.clear();seenOrder.length=0;lastFired.clear();recentArtwork.clear();},
    dispose(){disposed=true;end();seen.clear();seenOrder.length=0;lastFired.clear();recentArtwork.clear();},
  };
}

/** Append a validated reward selector, never replace or truncate existing rules. */
export function appendRewardRule(input:string,id:string,effect:TriggerEffect,view:TriggerView):string|null{
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(id))return null;
 const key='reward-redemption:'+id,existing=parseTriggerRules(input,view);
 if(existing.errors.length||existing.rules.some(rule=>rule.key===key))return null;
 const next=(input.trim()?input.trimEnd()+'\n':'')+key+' -> '+effect+' 5s';
 if(next.length>2500)return null;
 const parsed=parseTriggerRules(next,view);
 return !parsed.errors.length&&parsed.rules.length===existing.rules.length+1?next:null;
}
export function rewardTriggerEffects(view:TriggerView):TriggerEffect[]{
 return [...EFFECTS].filter(effect=>view!=='chat'||!WALL_ONLY.has(effect));
}

export interface TriggerRulePreset {
  readonly id:string;
  readonly name:string;
  readonly view:TriggerView;
  readonly description:string;
  readonly rules:string;
}

/** Curated trigger recipes authored in canonical DSL syntax so they round-trip
 * cleanly through parseTriggerRules and serializeTriggerRules. */
export const TRIGGER_RULE_PRESETS:readonly TriggerRulePreset[]=Object.freeze([
  Object.freeze({
    id:'wall-command-actions',
    name:'Wall Command Actions (silent)',
    view:'wall',
    description:'All twenty-two coordinated emote actions, opt-in moderator commands with cooldowns and no audio.',
    rules:WALL_SPECTACLES.map(effect=>'!'+effect+' -> '+effect+' @mods cd:15s sound:off art:emotes 8s').join('\n'),
  }),
  Object.freeze({
    id:'wall-spectacle-showcase',
    name:'Wall Spectacle Showcase',
    view:'wall',
    description:'Exercises all seven wall spectacles, emote particles, chimes, thresholds, chorus and role gates.',
    rules:[
      'raid >= 25 -> fireworks sound:fanfare art:emotes 9s',
      'subscription -> fountain sound:sparkle art:emotes 7s',
      'gift-subscription >= 5 -> pyramid sound:marimba art:emotes 8s',
      'cheer >= 500 -> rain-bounce cd:15s sound:glass-chord art:emotes 7s',
      'chorus:4 -> spiral cd:20s art:emotes 7s',
      '!conga -> conga @vip cd:30s art:emotes 8s',
      '!splat -> fling-stick @subs cd:20s art:emotes 6s',
      '!foil -> holo-foil @mods cd:25s 7s',
      '!finale -> fireworks @broadcaster cd:15s sound:fanfare art:emotes 10s',
    ].join('\n'),
  }),
  Object.freeze({
    id:'wall-choreography-conductor',
    name:'Choreography Conductor',
    view:'wall',
    description:'Choreography-safe publisher rules (no morph/palette) spanning priority tiers 1, 2 and 3 for cueGroup sync.',
    rules:[
      '!party -> confetti @any cd:45s art:emotes 5s',
      '!spotlight -> spotlight @mods cd:20s 7s',
      'chorus:4 -> spiral cd:25s art:emotes 7s',
      'raid >= 10 -> fireworks sound:fanfare art:emotes 9s',
      'subscription -> fountain sound:bell art:emotes 7s',
      'gift-subscription >= 5 -> pyramid sound:sparkle art:emotes 8s',
      'cheer >= 500 -> rain-bounce cd:15s sound:arcade art:emotes 7s',
      'stream-online -> pulse sound:glass-chord 6s',
    ].join('\n'),
  }),
  Object.freeze({
    id:'chat-theme-shifter',
    name:'Chat Theme Shifter',
    view:'chat',
    description:'Temporary Chat style-pack and Colorway palette morphs paired with emote-particle bursts.',
    rules:[
      '!paper -> style:paper @subs cd:30s 8s',
      '!crt -> style:phosphor @vip cd:30s 8s',
      '!clean -> style:plain @mods cd:10s 5s',
      'raid >= 10 -> palette:Synthwave84 sound:fanfare 9s',
      'subscription -> palette:Everforest-Light sound:marimba 7s',
      'cheer >= 1000 -> confetti cd:20s sound:sparkle art:emotes 7s',
      'chorus:4 -> rain cd:25s art:emotes 6s',
      '!darkmode -> palette:AMOLED @broadcaster cd:20s 8s',
    ].join('\n'),
  }),
  Object.freeze({
    id:'tiktok-live-reactor',
    name:'TikTok Live Reactor',
    view:'wall',
    description:'Audience engagement rules for TikTok likes, shares, joins, gifts and follows with burst cooldowns.',
    rules:[
      'tiktok-like >= 100 -> fountain cd:15s art:emotes 7s',
      'tiktok-share -> spiral cd:12s 6s',
      'tiktok-join -> pulse cd:10s 4s',
      'donation -> fireworks cd:10s sound:sparkle art:emotes 8s',
      'follow -> confetti cd:10s art:emotes 5s',
    ].join('\n'),
  }),
  Object.freeze({
    id:'minimal-mod-toolkit',
    name:'Minimal Mod Toolkit',
    view:'chat',
    description:'Silent, low-noise moderator and broadcast transition cues with long cooldowns.',
    rules:[
      '!brb -> spotlight @mods cd:60s 8s',
      '!focus -> pulse @broadcaster cd:60s 6s',
      'stream-online -> pulse cd:120s 6s',
      'stream-offline -> spotlight cd:120s 6s',
      'ad-break -> pulse cd:90s 5s',
      'shoutout -> spotlight cd:30s 7s',
    ].join('\n'),
  }),
]);
