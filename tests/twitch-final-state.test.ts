import {describe,it,expect} from 'vitest';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {createBroadcastStateCache} from '../src/shared/broadcast-state';
import {formatSocialAlert,createEventQueue} from '../src/events';
import {createEngagementWidget} from '../src/engagement-widget';
import {fromChatbusEvent} from '../src/live';
import {appendRewardRule} from '../src/overlay-triggers';
const s=(type:SocialSignalV1['event']['type'],time=1000,channel='garden'):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:channel,channelId:channel,origin:'live'},event:{type,id:String(time),occurredAtMs:time,receivedAtMs:time}});
describe('Twitch current state and event presentation',()=>{
 it('replays only active widget state, never alerts or ended widgets',()=>{
  const c=createBroadcastStateCache(()=>1000);
  c.retainSources(new Set(['twitch:garden']));
  const poll={...s('poll'),engagement:{kind:'poll' as const,phase:'progress' as const,id:'p',expiresAtMs:2000}};
  c.receive(poll);c.receive(s('subscription'));
  expect(c.snapshot()).toEqual([{...poll,source:{...poll.source,origin:'replay'}}]);
  c.receive({...poll,event:{...poll.event,occurredAtMs:1001},engagement:{...poll.engagement,phase:'end'}});
  expect(c.snapshot()).toEqual([]);
  c.receive(poll);expect(c.snapshot()).toEqual([]);
 });
 it('retires replaced activities and rejects delayed progress or lock regressions',()=>{
  const c=createBroadcastStateCache(()=>1000);c.retainSources(new Set(['twitch:garden']));
  const p=(id:string,phase:'progress'|'lock'|'end',t:number)=>({...s('prediction',t),engagement:{kind:'prediction' as const,id,phase}});
  c.receive(p('old','progress',1000));c.receive(p('new','lock',1001));
  c.receive(p('old','progress',1002));c.receive(p('new','progress',1003));
  expect(c.snapshot()[0]?.engagement).toMatchObject({id:'new',phase:'lock'});
 });
 it('keeps multiple goals and reward definitions independent, removes sources and respects reward removals',()=>{
  const c=createBroadcastStateCache(()=>1000);c.retainSources(new Set(['twitch:garden','twitch:other']));
  for(const id of ['a','b'])c.receive({...s('goal'),engagement:{kind:'goal',phase:'progress',id,current:1,target:2}});
  expect(c.snapshot()).toHaveLength(2);
  const reward={...s('reward-catalog'),reward:{id:'r',title:'Song',cost:500,enabled:true,status:'snapshot'}};
  c.receive(reward);expect(c.rewards()).toEqual([{channel:'garden',id:'r',title:'Song',cost:500,enabled:true}]);
  c.receive({...reward,event:{...reward.event,occurredAtMs:1001},reward:{...reward.reward,status:'removed'}});
  c.receive(reward);expect(c.rewards()).toEqual([]);
  c.retainSources(new Set(['twitch:other']));expect(c.snapshot()).toEqual([]);
 });
 it('renders reported resub tenure, anonymous cheers, and never alerts on snapshot or reward status',()=>{
  const r={...s('subscription'),actor:{platform:'twitch' as const,username:'fox'},subscription:{phase:'resub' as const,months:18,quote:'hello'}};
  expect(formatSocialAlert(r)).toMatchObject({title:'Resubscription',message:'fox resubscribed · 18 months!',quote:'hello'});
  expect(formatSocialAlert({...s('cheer'),cheer:{anonymous:true},measurements:{bits:50}})?.message).toBe('An anonymous viewer cheered 50 bits!');
  expect(formatSocialAlert({...s('reward-update'),reward:{status:'fulfilled',title:'Song'}})).toBeNull();
  const q=createEventQueue();expect(q.receive({...r,source:{...r.source,origin:'replay'}})).toBe(false);q.dispose();
 });
 it('creates a valid exact reward rule without replacing existing rules',()=>{
  expect(appendRewardRule('raid -> pulse 4s','Song-123','confetti','chat')).toBe('raid -> pulse 4s\nreward-redemption:Song-123 -> confetti 5s');
  expect(appendRewardRule('reward-redemption:Song-123 -> pulse 4s','Song-123','confetti','chat')).toBeNull();
  expect(appendRewardRule('','bad\nkey','pulse','chat')).toBeNull();
 });
 it('projects EventSub per-user chat clears even without a fabricated actor',()=>{
  expect(fromChatbusEvent({type:'system',platform:'twitch',timestamp:1000,data:{kind:'chat-clear-user',targetUserId:'123',targetUsername:'fox'}})).toEqual({type:'user-clear',userId:'123',username:'fox'});
 });
 it('renders simultaneous goals and removes only the disconnected channel',()=>{
  const root=document.createElement('div'),w=createEngagementWidget(root,{goal:true});
  try{for(const id of ['a','b'])w.receive({...s('goal'),engagement:{kind:'goal',phase:'progress',id,current:1,target:2}});
   w.receive({...s('goal',1000,'other'),engagement:{kind:'goal',phase:'progress',id:'c',current:1,target:2}});
   expect(root.querySelectorAll('[data-kind=goal]')).toHaveLength(3);
   w.retainChannels(new Set(['other']));expect(root.querySelectorAll('[data-kind=goal]')).toHaveLength(1);
  }finally{w.dispose();}
 });
});

it('retains current Kick poll state for late relay clients, removes it on deletion',()=>{
 const c=createBroadcastStateCache(()=>1000);
 c.retainSources(new Set(['kick:garden']));
 const s:SocialSignalV1={schemaVersion:1,producer:'chatbus',source:{platform:'kick',channelName:'garden',channelId:'1',origin:'live'},event:{type:'poll',occurredAtMs:1000,receivedAtMs:1000},engagement:{kind:'poll',id:'local',phase:'progress',title:'Choose',choices:[{id:'0',title:'A',votes:3}]}};
 c.receive(s);expect(c.snapshot()).toHaveLength(1);expect(c.snapshot()[0]?.source.origin).toBe('replay');
 c.receive({...s,event:{...s.event,occurredAtMs:1001},engagement:{...s.engagement!,phase:'end',status:'removed'}});
 expect(c.snapshot()).toHaveLength(0);
});

it('learns observed Kick reward IDs without retaining the redeemer or input, preserving the Twitch catalog',()=>{
 const c=createBroadcastStateCache(()=>1000);
 c.retainSources(new Set(['kick:garden','twitch:garden']));
 const signal:SocialSignalV1={schemaVersion:1,producer:'chatbus',source:{platform:'kick',channelName:'garden',origin:'live',upstream:'kick-native'},event:{type:'reward-redemption',occurredAtMs:1000,receivedAtMs:1000},actor:{platform:'kick',username:'viewer'},reward:{id:'Reward-AbC',title:'Thunder',input:'private input'}};
 c.receive(signal);
 expect(c.rewards()).toEqual([{channel:'garden',platform:'kick',observed:true,id:'Reward-AbC',title:'Thunder'}]);
 expect(c.snapshot()).toEqual([]);
 c.receive({...signal,event:{...signal.event,occurredAtMs:1001},reward:{id:'Reward-AbC',title:'Renamed'}});
 c.receive({...signal,source:{...signal.source,origin:'replay'},reward:{id:'Replay',title:'Replay'}});
 c.receive({...signal,reward:{title:'No identifier'}});
 expect(c.rewards()).toEqual([{channel:'garden',platform:'kick',observed:true,id:'Reward-AbC',title:'Renamed'}]);
 c.retainSources(new Set(['twitch:garden']));expect(c.rewards()).toEqual([]);
});
