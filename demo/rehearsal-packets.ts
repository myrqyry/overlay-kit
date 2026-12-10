import {sampleMessage} from './sample';
import {sampleSocialSignal,sampleTikTokAudience} from './sample-events';
import {ALERT_KINDS,type AlertKind} from '../src/event-overrides';
import type {RehearsalAction} from '../src/stage-rehearsal';
import type {SharedPacket} from '../src/shared-browser-transport';
import type {DisplayMessage} from '../src/chatbus';
export function rehearsalPackets(action:RehearsalAction,sequence:number):SharedPacket[]{
 const message=(i:number,chorus=false):DisplayMessage=>{
  const sample=sampleMessage(chorus?0:i);
  return {...sample,id:'rehearsal-'+sequence+'-'+i,platform:'twitch',channelName:'rehearsal',sourceId:'twitch:rehearsal',user:{...sample.user,id:'rehearsal-user-'+i,username:'rehearsal_user_'+i,name:'Viewer '+(i+1)},parts:sample.parts.map(p=>p.type==='emote'?{...p,emote:{...p.emote,url:new URL(p.emote.url,location.href).href}}:p)};
 };
 if(action.kind==='sample'||action.kind==='chorus')return Array.from({length:action.kind==='sample'?4:action.count},(_,i)=>({type:'event',value:{type:'message',message:message(i,action.kind==='chorus')}}));
 if(action.kind==='command'){
  const m=message(0);m.user.roles=action.role==='viewer'?[]:[{subs:'subscriber',vip:'vip',mods:'moderator',broadcaster:'broadcaster'}[action.role]];
  m.parts=[{type:'text',text:action.key+' '},...m.parts.filter(p=>p.type==='emote')];
  return [{type:'event',value:{type:'message',message:m}}];
 }
 const reward=action.key.startsWith('reward-redemption:'),kind=reward?'reward-redemption':action.key,count=action.count;
 const activity=sampleTikTokAudience(kind,count,'rehearsal-'+sequence,'rehearsal');
 if(activity)return [{type:'signal',value:activity}];
 const sample=sampleSocialSignal(sequence,ALERT_KINDS.includes(kind as AlertKind)?kind as AlertKind:'follow');
 return [{type:'signal',value:{...sample,source:{platform:kind==='donation'?'kick':'twitch',channelName:'rehearsal',origin:'test'},event:{...sample.event,id:'rehearsal-'+sequence,type:kind as typeof sample.event.type},measurements:kind==='cheer'?{bits:count}:kind==='raid'||kind==='gift-subscription'?{count}:undefined,...(kind==='donation'?{kickGift:{amount:count}}:{}),...(reward?{reward:{id:action.key.slice('reward-redemption:'.length)}}:{})}}];
}
