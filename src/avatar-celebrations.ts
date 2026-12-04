import type {SocialSignalV1} from '@myrqyry/chatbus';

export type AvatarCelebrationKind='raid'|'subscription'|'cheer'|'hype-train';
export const AVATAR_CELEBRATION_MS=1800;
const bounded=(value:unknown,max=128):string|null=>typeof value==='string'&&value.trim()&&value.length<=max?value:null;
/** Deduplication and rate admission only. No transport, timers or delayed queue. */
export function createAvatarCelebrationGate(now=()=>performance.now()){
 const seen=new Set<string>();
 let last=-Infinity;
 return {
  accept(signal:SocialSignalV1,allowTest=false):AvatarCelebrationKind|null{
   if(signal?.schemaVersion!==1||signal.producer!=='chatbus'||!signal.event||!signal.source)return null;
   const {source,event}=signal;
   if(source.origin==='replay'||(source.origin==='test'&&!allowTest))return null;
   const platform=bounded(source.platform,24),channel=bounded(source.channelId??source.channelName);
   if(!platform||!channel||!Number.isSafeInteger(event.occurredAtMs)||event.occurredAtMs<0)return null;
   let kind:AvatarCelebrationKind,key:string,otherKey:string|null=null;
   if(event.type==='hype-train'){
    const train=signal.hypeTrain,id=bounded(train?.id);
    if(platform!=='twitch'||!id||!train||(train.phase!=='begin'&&train.phase!=='end')||!Number.isSafeInteger(train.level)||train.level<1||!Number.isSafeInteger(train.total)||train.total<0)return null;
    kind='hype-train';
    key=JSON.stringify([platform,channel,kind,id,train.phase]);
    if(train.phase==='begin'&&seen.has(JSON.stringify([platform,channel,kind,id,'end'])))return null;
    if(train.phase==='end')otherKey=JSON.stringify([platform,channel,kind,id,'begin']);
   }else{
    switch(event.type){
     case 'raid':kind='raid';break;
     case 'subscription':case 'gift-subscription':if(signal.subscription?.phase==='end')return null;kind='subscription';break;
     case 'cheer':kind='cheer';break;
     default:return null;
    }
    const id=bounded(event.id??signal.message?.id,256);if(!id)return null;
    key=JSON.stringify([platform,channel,event.type,id]);
   }
   if(seen.has(key))return null;
   const remember=(value:string)=>{if(seen.has(value))return;if(seen.size>=512)seen.delete(seen.values().next().value!);seen.add(value);};
   remember(key);if(otherKey)remember(otherKey);
   const t=now();if(!Number.isFinite(t)||t-last<2000)return null;
   last=t;return kind;
  },
  clear(){seen.clear();last=-Infinity;},
 };
}
