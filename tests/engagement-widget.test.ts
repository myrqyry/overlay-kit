import {describe,it,expect,vi} from 'vitest';
import {createEngagementWidget} from '../src/engagement-widget';
import {createTriggerDirector,parseTriggerRules} from '../src/overlay-triggers';
import type {SocialSignalV1,EngagementEvidence} from '@myrqyry/chatbus';
const signal=(e:EngagementEvidence,time=1000):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelId:'1',channelName:'garden',origin:'test'},event:{id:String(time),type:e.kind,occurredAtMs:time,receivedAtMs:time},engagement:e});
describe('engagement cards',()=>{
 it('updates poll, prediction and goal independently, preserves cards and handles terminal results',()=>{
  vi.useFakeTimers();vi.setSystemTime(1000);
  const root=document.createElement('div'),w=createEngagementWidget(root,{poll:true,prediction:true,goal:true});
  try{
   const poll:EngagementEvidence={kind:'poll',id:'a',phase:'begin',title:'Choice',choices:[{id:'1',title:'One'},{id:'2',title:'Two'}]};
   w.receive(signal(poll));const card=root.querySelector('[data-kind=poll]')!;
   expect(card.querySelector('progress')).toBeNull();
   w.receive(signal({...poll,phase:'progress',choices:[{id:'1',title:'One',votes:3},{id:'2',title:'Two',votes:7}]},1001));
   expect(root.querySelector('[data-kind=poll]')).toBe(card);expect(card.textContent).toContain('7 votes');
   const prediction:EngagementEvidence={kind:'prediction',id:'b',phase:'lock',title:'Win?',choices:[{id:'y',title:'Yes',points:50,users:2}]};
   w.receive(signal(prediction));expect(root.querySelector('[data-kind=prediction]')?.textContent).toContain('Locked');
   w.receive(signal({...prediction,phase:'end',status:'resolved',winnerId:'y'},1002));
   expect(root.querySelector('[data-winner=true]')?.textContent).toContain('Yes');
   expect(w.receive(signal({...prediction,phase:'progress'},1003))).toBe(false);
   w.receive(signal({kind:'goal',id:'g',phase:'progress',goalType:'follower',current:9,target:10}));
   expect(root.querySelector('[data-kind=goal] progress')).not.toBeNull();
   vi.advanceTimersByTime(5000);expect(root.querySelector('[data-kind=prediction]')).toBeNull();
   expect(root.querySelector('[data-kind=goal]')).not.toBeNull();
  }finally{w.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
 });
 it('matches exact reward IDs before generic rule, preserves case and ignores replay',()=>{
  vi.useFakeTimers();
  try{
   const text='reward-redemption -> pulse 4s\nreward-redemption:AbC-123 -> confetti 5s';
   expect(parseTriggerRules(text,'chat').errors).toEqual([]);
   const d=createTriggerDirector('chat',text);
   const base:SocialSignalV1={...signal({kind:'goal',id:'g',phase:'begin'}),event:{type:'reward-redemption',id:'r',occurredAtMs:1000,receivedAtMs:1000},reward:{id:'AbC-123'}};
   expect(d.receiveSignal(base)).toBe(true);expect(d.active()?.effect).toBe('confetti');
   expect(d.receiveSignal({...base,event:{...base.event,id:'r2'},reward:{id:'abc-123'}})).toBe(true);expect(d.active()?.effect).toBe('pulse');
   d.dispose();
  }finally{vi.useRealTimers();}
 });
});

it('renders native Kick polls independently of Twitch with colliding channel IDs',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const root=document.createElement('div'),w=createEngagementWidget(root,{poll:true});
 try{
  const poll:EngagementEvidence={kind:'poll',id:'a',phase:'progress',title:'Kick choice',choices:[{id:'0',title:'One',votes:2},{id:'1',title:'Two',votes:4}]};
  const kick={...signal(poll),source:{...signal(poll).source,platform:'kick' as const}};
  expect(w.receive(kick)).toBe(true);
  w.receive(signal({...poll,title:'Twitch choice'}));
  expect(root.querySelectorAll('[data-kind=poll]')).toHaveLength(2);
  w.receive({...kick,event:{...kick.event,occurredAtMs:1001},engagement:{...poll,phase:'end',status:'removed',choices:undefined}});
  expect(root.querySelector('[data-phase=end]')?.textContent).toContain('Removed');
  w.retainSources(new Set(['twitch:garden']));
  expect(root.querySelectorAll('[data-kind=poll]')).toHaveLength(1);
  expect(root.textContent).toContain('Twitch choice');
 }finally{w.dispose();vi.useRealTimers();}
});

it('keeps two case-distinct YouTube broadcasts independent even with the same broadcaster ID',()=>{
 const root=document.createElement('div'),w=createEngagementWidget(root,{poll:true});
 const a='jfKfPfyJRdk',b='jfkfPfyJRdk';
 const p={kind:'poll' as const,id:'poll-1',phase:'progress' as const,title:'First broadcast'};
 const make=(channelName:string,title:string)=>({...signal({...p,title},Date.now()),source:{platform:'youtube' as const,channelId:'same-owner',channelName,origin:'live' as const}});
 try{
  expect(w.receive(make(a,'First broadcast'))).toBe(true);expect(w.receive(make(b,'Second broadcast'))).toBe(true);
  expect(root.querySelectorAll('[data-kind=poll]')).toHaveLength(2);
  w.removeChannel(a,'same-owner','youtube');
  expect(root.querySelectorAll('[data-kind=poll]')).toHaveLength(1);
  expect(root.textContent).toContain('Second broadcast');
  w.retainSources(new Set(['youtube:'+b]));expect(root.querySelectorAll('[data-kind=poll]')).toHaveLength(1);
 }finally{w.dispose();}
});
