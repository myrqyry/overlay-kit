import {broadcastMembership,broadcastSourceRef,widgetRetention} from '../src/broadcast-state-policy';
import type {WireLiveSourceStatus} from '../src/live-client';
import {liveSourceKey} from '../src/live-platform';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {createPinnedState} from '../src/pinned-state';
import {createStreamState} from '../src/stream-status';
type Reward={channel:string;id:string;title:string;cost?:number;bitsCost?:number;kind?:'custom-power-up';paused?:boolean;outOfStock?:boolean;enabled?:boolean;platform?:'kick';observed?:true};
type RewardRecord=Reward&{observedAt?:number};
type Entry={signal:SocialSignalV1;deadline:number;source:string};
type Stamp={time:number;id:string;terminal:boolean;source:string};
const safe=(v:unknown,max=128)=>typeof v==='string'?v.trim().slice(0,max):'';
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const MAX_STATE=32,MAX_REWARDS=200,MAX_STAMPS=512;
/** Only current state is retained. Purchases, chat text and terminal notices
 * are not replayed when a browser source joins. Source membership is authoritative. */
export function createBroadcastStateCache(now=Date.now){
 const states=new Map<string,Entry>(),rewards=new Map<string,RewardRecord>(),stamps=new Map<string,Stamp>(),retired=new Map<string,Stamp>();
 const pins=createPinnedState(now),streams=createStreamState();
 let sources=new Set<string>();
 const trim=<T>(map:Map<string,T>,limit:number)=>{while(map.size>limit)map.delete(map.keys().next().value!);};
 function stamp(key:string,time:number,id:string,terminal:boolean,source:string,allowResume=false){
  const prev=stamps.get(key);
  if(prev&&(time<prev.time||(prev.id===id&&prev.terminal&&!allowResume)))return false;
  stamps.delete(key);stamps.set(key,{time,id,terminal,source});trim(stamps,MAX_STAMPS);return true;
 }
 function prune(){const time=now();for(const [k,v] of states)if(v.deadline<=time){states.delete(k);const prev=stamps.get(k);if(prev){retired.set(JSON.stringify([k,prev.id]),{...prev,terminal:true});trim(retired,MAX_STAMPS);}}}
 function retainSources(next:ReadonlySet<string>){
   sources=new Set(next);pins.retainSources(next);streams.retainSources(next);
   for(const [k,v] of states)if(!sources.has(v.source))states.delete(k);
   for(const [k,v] of rewards)if(!sources.has((v.platform??'twitch')+':'+v.channel.toLowerCase()))rewards.delete(k);
   for(const [k,v] of stamps)if(!sources.has(v.source))stamps.delete(k);
   for(const [k,v] of retired)if(!sources.has(v.source))retired.delete(k);
 }
 function invalidateWidgets(source:string,preserveStream=false){
   pins.removeSource(source);
   if(!preserveStream)streams.removeSource(source);
   for(const [k,v] of states)if(v.source===source)states.delete(k);
 }
 function connectionState(platform:string,channel:string,state:WireLiveSourceStatus['state']){
  const ref=broadcastSourceRef(platform,channel);
  if(!ref||!sources.has(ref.key))return;
  const retention=widgetRetention(platform,state);
  if(retention!=='all')invalidateWidgets(ref.key,retention==='stream');
 }
 return {
  retainSources,invalidateWidgets,connectionState,
  retainStatusSources(statuses:readonly WireLiveSourceStatus[]){
   const membership=broadcastMembership(statuses);
   retainSources(membership.active);
   for(const key of membership.active)if(!membership.widgets.has(key))invalidateWidgets(key,true);
  },
  receive(signal:SocialSignalV1){
   if(signal?.schemaVersion!==1||signal.producer!=='chatbus'||!signal.event||!(signal.source?.platform==='twitch'||signal.source?.platform==='youtube'&&(signal.event.type==='poll'||signal.event.type==='broadcast-state-reset')||signal.source?.platform==='kick'&&(signal.event.type==='poll'||signal.event.type==='broadcast-state-reset'||signal.event.type==='reward-redemption'||signal.event.type==='reward-catalog'||signal.event.type==='message-pin'||signal.event.type==='message-unpin'||signal.event.type==='message-delete'||signal.event.type==='stream-online'||signal.event.type==='stream-offline'))||signal.source.origin==='test')return;
   const rawChannel=safe(signal.source.channelName,64),channel=signal.source.platform==='youtube'?rawChannel:rawChannel.toLowerCase(),source=liveSourceKey(signal.source.platform,channel),time=signal.event?.occurredAtMs;
   if(!channel||!sources.has(source)||!count(time))return;
   if(signal.stream){streams.receive(signal);return;}
   if(signal.pin){pins.receive(signal);return;}
   if(signal.event.type==='broadcast-state-reset'){
    pins.removeSource(source);streams.removeSource(source);
    for(const [k,v] of states)if(v.source===source)states.delete(k);
    for(const [k,v] of rewards)if((v.platform??'twitch')===signal.source.platform&&v.channel===channel)rewards.delete(k);
    for(const [k,v] of stamps)if(v.source===source)stamps.delete(k);
    for(const [k,v] of retired)if(v.source===source)retired.delete(k);
    return;
   }
   if(signal.source.platform==='kick'&&(signal.event.type==='reward-redemption'||signal.event.type==='reward-catalog')){
    // Replay only the observed definition, never a past redemption.
    if(signal.source.upstream!=='kick-native'||(signal.event.type==='reward-redemption'
     ?signal.source.origin!=='live':signal.source.origin!=='replay'||signal.reward?.status!=='observed'))return;
    const r=signal.reward,id=r?.id,title=safe(r?.title,100);
    if(typeof id!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(id)||!title)return;
    const key=JSON.stringify([source,'reward',id]);
    if(time<(rewards.get(key)?.observedAt??-1)||!stamp(key,time,id,false,source))return;
    rewards.delete(key);rewards.set(key,{channel,platform:'kick',observed:true,observedAt:time,id,title,...(count(r?.cost)?{cost:r.cost}:{})});
    trim(rewards,MAX_REWARDS);return;
   }
   if(signal.event.type==='reward-catalog'){
    const r=signal.reward,id=safe(r?.id),title=safe(r?.title,100);
    if(!id||!r||!['snapshot','added','updated','removed'].includes(r.status??''))return;
    const key=JSON.stringify([source,'reward',id]),removed=r.status==='removed';
    if(!stamp(key,time,id,removed,source,r.status==='added'&&time>(stamps.get(key)?.time??-1)))return;
    if(removed)rewards.delete(key);
    else if(title){rewards.set(key,{channel,id,title,observedAt:time,...(r.kind==='custom-power-up'?{kind:'custom-power-up' as const,...(count(r.bitsCost)?{bitsCost:r.bitsCost}:{}),...(r.paused===true?{paused:true}:{}),...(r.outOfStock===true?{outOfStock:true}:{})}:count(r.cost)?{cost:r.cost}:{}),...(typeof r.enabled==='boolean'?{enabled:r.enabled}:{})});trim(rewards,MAX_REWARDS);}
    return;
   }
   const v=signal.event.type==='hype-train'?signal.hypeTrain:signal.engagement;
   if(!v||!safe(v.id)||!['begin','progress','lock','end'].includes(v.phase))return;
   const kind=signal.event.type;
   if(!['hype-train','poll','prediction','goal','charity'].includes(kind)||(signal.engagement&&signal.engagement.kind!==kind))return;
   const id=safe(v.id),key=JSON.stringify([source,kind,kind==='goal'?id:'']),terminal=v.phase==='end';
   const previous=stamps.get(key),old=states.get(key)?.signal;
   const retiredKey=JSON.stringify([key,id]),retiredAt=retired.get(retiredKey);
   const resume=kind==='charity'&&v.phase==='begin'&&time>(retiredAt?.time??previous?.time??-1);
   if(retiredAt&&!resume)return;
   if(old?.engagement?.id===id&&old.engagement.phase==='lock'&&v.phase!=='end'&&v.phase!=='lock')return;
   if(!stamp(key,time,id,terminal,source,resume))return;
   if(resume)retired.delete(retiredKey);
   if(previous&&previous.id!==id){
     retired.set(JSON.stringify([key,previous.id]),{...previous,terminal:true});trim(retired,MAX_STAMPS);
   }
   if(terminal){retired.set(retiredKey,{time,id,terminal:true,source});trim(retired,MAX_STAMPS);}
   if(terminal){if(states.get(key)?.signal.engagement?.id===id||states.get(key)?.signal.hypeTrain?.id===id)states.delete(key);return;}
   const deadline=kind==='goal'||kind==='charity'||kind==='prediction'&&v.phase==='lock'?Infinity:
    count(v.expiresAtMs)?v.expiresAtMs+(kind==='hype-train'?0:30000):time+300000;
   if(deadline<=now())return;
   states.delete(key);states.set(key,{signal,deadline,source});trim(states,MAX_STATE);
  },
  snapshot(){prune();return [...states.values(),...pins.snapshot().map(([,entry])=>entry),...streams.snapshot().map(([,signal])=>({signal}))].map(({signal})=>({...signal,source:{...signal.source,origin:'replay' as const}}));},
  observedRewardSnapshot():SocialSignalV1[]{
   return [...rewards.values()].flatMap(r=>r.platform==='kick'&&r.observed&&r.observedAt!==undefined?[{
    schemaVersion:1,producer:'chatbus',source:{platform:'kick',channelName:r.channel,origin:'replay',upstream:'kick-native'},
    event:{type:'reward-catalog',occurredAtMs:r.observedAt,receivedAtMs:r.observedAt},
    reward:{id:r.id,title:r.title,status:'observed',...(r.cost!==undefined?{cost:r.cost}:{})},
   }]:[]);
  },
  twitchRewardSnapshot():SocialSignalV1[]{
   return [...rewards.values()].flatMap(r=>!r.platform&&r.observedAt!==undefined?[{
    schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:r.channel,origin:'replay'},
    event:{type:'reward-catalog',occurredAtMs:r.observedAt,receivedAtMs:r.observedAt},
    reward:{id:r.id,title:r.title,status:'snapshot',...(r.kind==='custom-power-up'?{kind:r.kind,...(r.bitsCost!==undefined?{bitsCost:r.bitsCost}:{}),...(r.paused?{paused:true}:{}),...(r.outOfStock?{outOfStock:true}:{})}:r.cost!==undefined?{cost:r.cost}:{}),...(r.enabled!==undefined?{enabled:r.enabled}:{})},
   }]:[]);
  },
  rewards(){return [...rewards.values()].map(({observedAt,...reward})=>reward).sort((a,b)=>a.channel.localeCompare(b.channel)||a.title.localeCompare(b.title));},
 };
}
