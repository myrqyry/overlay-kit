import {eventInteger} from './overlay-locale';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import type {EventAlert} from './events';
import {normalizeEventTier} from './event-overrides';

const MAX_NOTIFICATIONS=32;
const bounded=(value:unknown,max=128):string|undefined=>
  typeof value==='string'&&value.length<=max&&value.trim()?value.trim():undefined;
export function normalizeCoalesceMs(value:unknown):number{
  return typeof value==='number'&&Number.isFinite(value)?Math.min(5000,Math.max(0,Math.floor(value))):0;
}
interface Batch {
  scope:string;
  started:number;
  ids:Set<string>;
}
/** Only waiting cards merge. No additional timer, admission delay, or
 * guess that a gift total and its child notifications are independent. */
export function createEventCoalescer(){
  let batches=new WeakMap<EventAlert,Batch>();
  function scopeFor(signal:SocialSignalV1,alert:EventAlert):string|undefined{
    if(!alert.key||!bounded(signal.event.id,120)||!['follow','cheer','gift-subscription'].includes(alert.kind))return;
    const room=signal.source.channelId!==undefined?bounded(signal.source.channelId):bounded(signal.source.channelName);
    const actor=signal.actor?.id!==undefined?bounded(signal.actor.id):bounded(signal.actor?.username)?.toLowerCase();
    for(const field of [signal.source.connectionId,signal.source.upstream])if(field!==undefined&&!bounded(field))return;
    if(!room||!actor||signal.subscription?.anonymous===true||signal.cheer?.anonymous===true)return;
    if(signal.actor?.platform!==signal.source.platform)return;
    // An envelope correlation key is not proof of independent cheer amounts.
    if(alert.kind==='cheer'&&(signal.upstreamBatchId!==undefined||alert.thresholdCount===undefined||alert.thresholdCount<=0))return;
    return JSON.stringify([alert.kind,signal.source.platform,signal.source.channelId?'id':'name',room,
      signal.source.connectionId??'',signal.source.upstream??'',signal.source.origin??'live',
      normalizeEventTier(alert.tier),alert.kind==='follow'?'':signal.actor?.id?'id:'+actor:'login:'+actor]);
  }
  function track(signal:SocialSignalV1,alert:EventAlert,time:number){
    const scope=scopeFor(signal,alert);
    if(scope&&alert.key)batches.set(alert,{scope,started:time,ids:new Set([alert.key])});
  }
  function merge(previous:EventAlert,signal:SocialSignalV1,alert:EventAlert,time:number,windowMs:number):EventAlert|undefined{
    const batch=batches.get(previous);
    if(!batch||!alert.key||batch.ids.has(alert.key)||batch.ids.size>=MAX_NOTIFICATIONS||
      time<batch.started||time-batch.started>windowMs||scopeFor(signal,alert)!==batch.scope)return;
    const notifications=batch.ids.size+1;
    const values={...previous.values,notifications:String(notifications)};
    const {quote:_,quoteParts:__,...rest}=previous;
    let combined:EventAlert;
    if(alert.kind==='cheer'){
      const bits=(previous.thresholdCount??0)+(alert.thresholdCount??0);
      if(!Number.isSafeInteger(bits))return;
      values.bits=String(bits);
      combined={...rest,wording:{kind:'cheer',actor:values.viewer||'',anonymous:false,batch:true},values,thresholdCount:bits,message:(values.viewer||'A viewer')+' cheered ' +eventInteger(bits)+' bits across '+eventInteger(notifications)+' alerts!'};
    }else if(alert.kind==='gift-subscription'){
      // Count is intentionally unavailable to templates: the maximum is
      // not an additive gift total. Thresholds use the largest known batch.
      const largest=previous.thresholdCount===undefined&&alert.thresholdCount===undefined?undefined:Math.max(previous.thresholdCount??0,alert.thresholdCount??0);
      delete values.count;
      combined={...rest,wording:{kind:'gift',actor:values.viewer||'',anonymous:false,batch:true},values,thresholdCount:largest,message:(values.viewer||'A viewer')+' sent '+eventInteger(notifications)+' gift notifications'+(largest!==undefined?' · largest reported batch: '+eventInteger(largest)+' subscription'+(largest===1?'':'s'):'')};
    }else{
      delete values.viewer;delete values.count;
      combined={...rest,wording:{kind:'batchFollow',actor:'',anonymous:false,batch:true},values,title:'New followers',message:eventInteger(notifications)+' follow notifications!'};
    }
    batch.ids.add(alert.key);
    batches.delete(previous);
    batches.set(combined,batch);
    return combined;
  }
  return {track,merge,contains:(alert:EventAlert,key:string)=>batches.get(alert)?.ids.has(key)===true,clear(){batches=new WeakMap();}};
}
