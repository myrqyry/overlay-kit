import {expect,it,vi} from 'vitest';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {createSessionMilestones,createSessionMilestoneWidget} from '../src/session-milestones';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
const signal=(type:SocialSignalV1['event']['type'],id:string,measurements?:SocialSignalV1['measurements']):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'live'},event:{type,id,occurredAtMs:1000,receivedAtMs:1000},measurements});
it('counts only explicit identifiable live observations and never infers a gift quantity',()=>{
 const s=createSessionMilestones();
 s.receive(signal('subscription','s1'));
 s.receive({...signal('subscription','s2'),subscription:{phase:'resub',months:12}});
 s.receive({...signal('subscription','s3'),subscription:{phase:'start',gift:true}});
 s.receive(signal('subscription-received','s4'));
 s.receive(signal('subscription-end','s5'));
 s.receive(signal('gift-subscription','g1',{count:5}));
 s.receive(signal('gift-subscription','g2'));
 s.receive(signal('cheer','c1',{bits:150}));
 s.receive(signal('cheer','c2',{amount:'50'}));
 s.receive(signal('raid','r1',{count:42}));
 s.receive(signal('raid','r2'));
 s.receive({...signal('donation','k',{count:20,bits:20}),kickGift:{amount:20}});
 expect(s.snapshot()).toEqual({subscriptions:2,gifts:5,bits:150,raids:2,raidViewers:42,limited:false});
});
it('rejects replay, synthetic and ambiguous batches, deduplicates across transport reconnects but separates rooms',()=>{
 const s=createSessionMilestones();
 const a=signal('cheer','one',{bits:100});
 expect(s.receive(a)).toBe(true);
 expect(s.receive({...a,source:{...a.source,connectionId:'new',upstream:'native'}})).toBe(false);
 expect(s.receive({...a,source:{...a.source,channelName:'GARDEN',channelId:'10'}})).toBe(false);
 expect(s.receive({...a,source:{...a.source,channelName:'other'}})).toBe(true);
 for(const origin of ['replay','test',undefined] as const)expect(s.receive({...a,event:{...a.event,id:String(origin)},source:{...a.source,origin}})).toBe(false);
 expect(s.receive({...a,event:{...a.event,id:undefined}})).toBe(false);
 expect(s.receive({...signal('cheer','bad',{bits:1.5})})).toBe(false);
 expect(s.receive({...signal('cheer','batch',{bits:200}),upstreamBatchId:'batch'})).toBe(false);
 expect(s.receive({...signal('cheer','third',{bits:200}),source:{...a.source,upstream:'streamlabs'}})).toBe(false);
 expect(s.snapshot().bits).toBe(200);
});
it('fails closed at a bounded identity limit instead of evicting and double counting',()=>{
 const s=createSessionMilestones({capacity:2});
 s.receive(signal('subscription','one'));s.receive(signal('subscription','two'));
 expect(s.receive(signal('subscription','one'))).toBe(false);
 expect(s.receive(signal('subscription','three'))).toBe(true); // visible tracking-limit transition
 expect(s.snapshot()).toMatchObject({subscriptions:2,limited:true});
 s.clear();expect(s.snapshot()).toMatchObject({subscriptions:0,limited:false});
 expect(s.receive(signal('subscription','one'))).toBe(true);
});
it('retains mounted card, resets on disable and keeps explicitly synthetic preview separate',()=>{
 vi.useFakeTimers();
 const root=document.createElement('div'),w=createSessionMilestoneWidget(root,{enabled:true,preview:true});
 try{
  const a=signal('cheer','live',{bits:1234}),b={...a,event:{...a.event,id:'test'},source:{...a.source,origin:'test' as const}};
  const card=root.querySelector('.overlay-session-milestones-card');
  expect(card).not.toBeNull();expect(w.receive(b)).toBe(false);
  w.receive(b,true);expect(card?.querySelector('[data-metric=bits]')?.textContent).toContain('1,234');
  expect(card?.textContent).toContain('Preview');
  w.receive(a);expect(card?.querySelector('[data-metric=bits]')?.textContent).toContain('1,234');
  expect(card?.textContent).not.toContain('Preview');
  w.receive(b,true);expect(w.snapshot().bits).toBe(1234);
  expect(root.querySelector('.overlay-session-milestones-card')).toBe(card);
  w.configure({enabled:false});expect(root.querySelector('.overlay-session-milestones-card')).toBeNull();
  w.configure({enabled:true});expect(w.snapshot().bits).toBe(0);
 }finally{w.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
});
it('round trips only the Events opt-in',()=>{
 const o=normalizeOptions({eventSessionMilestones:true});
 expect(readOptions(writeOptions(o,'events'),'events').eventSessionMilestones).toBe(true);
 expect(readOptions(writeOptions(o,'chat'),'chat').eventSessionMilestones).toBe(false);
});
