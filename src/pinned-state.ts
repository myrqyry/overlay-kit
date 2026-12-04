import {validateInlineParts,type RichSocialSignal} from './event-inline-evidence';
import type {SocialSignalV1} from '@myrqyry/chatbus';
export type PinEntry={signal:RichSocialSignal;deadline:number};
const clean=(v:unknown,max:number)=>typeof v==='string'?v.trim().slice(0,max):'';
/** Shared bounded current-state projection for the browser and local relay.
 * Kick unknown duration has a five-minute safety limit. Twitch observations
 * carry a renewable 90-second freshness lease, bounded by provider expiry. */
export function createPinnedState(now=Date.now){
 const entries=new Map<string,PinEntry>(),times=new Map<string,number>();
 function prune(){for(const [key,e] of entries)if(e.deadline<=now())entries.delete(key);}
 return {
  receive(s:SocialSignalV1){
   const p=s?.pin,t=s?.event?.occurredAtMs,channel=clean(s?.source?.channelName,64).toLowerCase();
   if(s?.schemaVersion!==1||s.producer!=='chatbus'||!(s.source?.platform==='kick'||s.source?.platform==='twitch')||!channel||!p||!Number.isSafeInteger(t)||t<0)return false;
   const twitch=s.source.platform==='twitch';
   const key=s.source.platform+':'+channel,old=entries.get(key);
   if(twitch&&p.phase==='set'&&s.source.origin!=='replay')return false;
   if(t<(times.get(key)??-1))return false;
   if(p.phase==='remove'&&(s.event.type==='message-unpin'||s.event.type==='message-delete')){
    if(p.messageId&&old?.signal.pin?.messageId!==p.messageId)return false;
    entries.delete(key);
   }else if(p.phase==='set'&&s.event.type==='message-pin'){
    const messageId=clean(p.messageId,128),text=clean(p.text,500),username=clean(p.username,64);
    if(!messageId||!text||!username)return false;
    const expiry=Math.min(Number.isSafeInteger(p.expiresAtMs)?p.expiresAtMs!:Infinity,t+(twitch?90000:Number.isSafeInteger(p.expiresAtMs)?86400000:300000));
    if(expiry<=now())return false;
    // Do not extend the lifetime on a duplicate frame for the active message.
    const deadline=!twitch&&old?.signal.pin?.messageId===messageId?Math.min(expiry,old.deadline):expiry;
    const parts=validateInlineParts((s as RichSocialSignal).pinParts,text);
    entries.delete(key);entries.set(key,{signal:{...s,pinParts:parts,pin:{phase:'set',messageId,text,username,...(clean(p.pinnedBy,64)?{pinnedBy:clean(p.pinnedBy,64)}:{}),expiresAtMs:deadline}},deadline});
    while(entries.size>8)entries.delete(entries.keys().next().value!);
   }else return false;
   times.delete(key);times.set(key,t);while(times.size>64)times.delete(times.keys().next().value!);
   return true;
  },
  snapshot(){prune();return [...entries.entries()];},
  retainSources(sources:ReadonlySet<string>){for(const k of entries.keys())if(!sources.has(k))entries.delete(k);for(const k of times.keys())if(!sources.has(k))times.delete(k);},
  removeSource(key:string){entries.delete(key);times.delete(key);},
  clear(){entries.clear();times.clear();}
 };
}
