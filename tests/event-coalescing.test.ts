import {expect,it,vi} from 'vitest';
import {createEventQueue,createEventOverlay} from '../src/events';
import {sampleSocialSignal} from '../demo/sample-events';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {SocialSignalV1} from '@myrqyry/chatbus';
const signal=(kind:SocialSignalV1['event']['type'],id:string,actor='fox',count=1):SocialSignalV1=>({
 schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelId:'garden',connectionId:'one',origin:'live'},
 actor:{platform:'twitch',id:actor,username:actor,displayName:actor},
 event:{type:kind,id,occurredAtMs:1,receivedAtMs:1,tier:kind==='gift-subscription'?'1':undefined},
 measurements:kind==='cheer'?{bits:count}:{count},
});
it('keeps the active alert and merges waiting cheers before capacity eviction; duplicates never add bits',()=>{
 let now=0;const q=createEventQueue({now:()=>now,durationMs:1000,coalesceMs:2500,maxQueued:2});
 q.receive(signal('raid','active'));q.receive(signal('cheer','a','fox',100));
 now=100;q.receive(signal('cheer','b','fox',200));expect(q.receive(signal('cheer','b','fox',200))).toBe(false);
 q.receive(signal('follow','f','other'));
 expect(q.snapshot()?.kind).toBe('raid');expect(q.pending()).toBe(2);
 now=1000;q.advance();
 expect(q.snapshot()).toMatchObject({kind:'cheer',thresholdCount:300,values:{bits:'300'},message:'fox cheered 300 bits across 2 alerts!'});
 now=2000;q.advance();expect(q.snapshot()?.kind).toBe('follow');
});
it('summarizes ambiguous gift cascades without adding aggregate and individual totals',()=>{
 let now=0;const q=createEventQueue({now:()=>now,durationMs:1000,coalesceMs:2500});
 q.receive(signal('raid','active'));
 q.receive(signal('gift-subscription','batch','fox',10));
 for(let i=0;i<10;i++)q.receive(signal('gift-subscription','child'+i,'fox',1));
 expect(q.pending()).toBe(1);
 now=1000;q.advance();
 expect(q.snapshot()).toMatchObject({kind:'gift-subscription',thresholdCount:10,message:'fox sent 11 gift notifications · largest reported batch: 10 subscriptions'});
 expect(q.snapshot()?.values?.count).toBeUndefined();
});
it('isolates channels, providers, tiers, actors, upstreams and fixed windows; never groups unknown identities or unkeyed events',()=>{
 let now=0;const q=createEventQueue({now:()=>now,durationMs:10000,coalesceMs:2500,maxQueued:24});
 q.receive(signal('raid','active'));
 const first=signal('cheer','a','fox',100);q.receive(first);
 q.receive({...first,event:{...first.event,id:'b'},source:{...first.source,channelId:'other'}});
 q.receive({...first,event:{...first.event,id:'c'},source:{...first.source,upstream:'streamlabs'}});
 q.receive({...first,event:{...first.event,id:'d'},actor:undefined});
 q.receive({...first,event:{...first.event,id:undefined}});
 q.receive(signal('cheer','e','other',100));
 q.receive(signal('gift-subscription','g','fox',1));
 const gift=signal('gift-subscription','g2','fox',2);gift.event.tier='3';q.receive(gift);
 now=2501;q.receive({...gift,event:{...gift.event,id:'g3'}});
 expect(q.pending()).toBe(9);
});
it('groups follow notifications without claiming a unique follower count and preserves disabled defaults',()=>{
 let now=0;const q=createEventQueue({now:()=>now,durationMs:1000,coalesceMs:2500});
 q.receive(signal('raid','r'));q.receive(signal('follow','a','fox'));q.receive(signal('follow','b','owl'));
 expect(q.pending()).toBe(1);now=1000;q.advance();
 expect(q.snapshot()?.message).toBe('2 follow notifications!');
 expect(q.snapshot()?.values?.viewer).toBeUndefined();
 const ordinary=createEventQueue();ordinary.receive(signal('raid','r'));ordinary.receive(signal('follow','a'));ordinary.receive(signal('follow','b'));expect(ordinary.pending()).toBe(2);
});
it('applies admission before coalescing and resolves thresholds/dwell from the displayed summary',()=>{
 vi.useFakeTimers();const root=document.createElement('div');
 const overlay=createEventOverlay(root,{coalesceMs:2500,minCheerBits:100,durationMs:1000,exit:'none',showProgress:true,audioEnabled:false,overrides:[{kind:'cheer',minCount:300,settings:{durationMs:3000,accent:'rose'}}]});
 try{
  overlay.receive(signal('raid','r'));overlay.receive(signal('cheer','a','fox',100));overlay.receive(signal('cheer','small','fox',99));overlay.receive(signal('cheer','b','fox',200));
  expect(overlay.state().pending).toBe(1);vi.advanceTimersByTime(1000);
  expect(overlay.snapshot()?.thresholdCount).toBe(300);
  expect(root.querySelector<HTMLElement>('.overlay-event-progress')?.style.animationDuration).toBe('3000ms');
  expect(root.querySelector<HTMLElement>('.overlay-events')?.dataset.accent).toBe('rose');
  overlay.replayLast();vi.advanceTimersByTime(3000);expect(overlay.snapshot()).toBeNull();
 }finally{overlay.dispose();vi.useRealTimers();}
});
it('round trips opt-in merge window, clamps settings and disables legacy behavior by default',()=>{
 const opts=normalizeOptions({eventCoalesceMs:2500});expect(readOptions(writeOptions(opts,'events'),'events').eventCoalesceMs).toBe(2500);
 expect(normalizeOptions({}).eventCoalesceMs).toBe(0);
 expect(normalizeOptions({eventCoalesceMs:100000}).eventCoalesceMs).toBe(5000);
});

it('bounds group size and keeps a fixed window rather than extending it on each arrival',()=>{
 let now=0;const q=createEventQueue({now:()=>now,durationMs:10000,coalesceMs:2500,maxQueued:24});
 q.receive(signal('raid','r'));for(let i=0;i<33;i++)q.receive(signal('follow','f'+i,'viewer'+i));
 expect(q.pending()).toBe(2);
 now=2499;q.receive(signal('follow','near','another'));expect(q.pending()).toBe(2);
 now=2501;q.receive(signal('follow','late','last'));expect(q.pending()).toBe(3);
 now=10000;q.advance();expect(q.snapshot()?.values?.notifications).toBe('32');
 now=20000;q.advance();expect(q.snapshot()?.values?.notifications).toBe('2');
});
it('does not merge correlated-envelope cheers or overflow numeric precision, and preserves pending groups on unrelated edits',()=>{
 let now=0;const q=createEventQueue({now:()=>now,durationMs:10000,coalesceMs:2500,maxQueued:24});
 q.receive(signal('raid','r'));
 q.receive({...signal('cheer','a','fox',100),upstreamBatchId:'one'});
 q.receive({...signal('cheer','b','fox',200),upstreamBatchId:'one'});
 q.receive(signal('cheer','c','fox',Number.MAX_SAFE_INTEGER));
 q.receive(signal('cheer','d','fox',100));expect(q.pending()).toBe(4);
 q.configure({priority:true});q.receive(signal('cheer','e','fox',200));expect(q.pending()).toBe(4);
 q.configure({coalesceMs:0});q.configure({coalesceMs:2500});q.receive(signal('cheer','f','fox',100));expect(q.pending()).toBe(5);
});
it('uses notification templates without implying a total gift count and clears old groups',()=>{
 const root=document.createElement('div');
 const overlay=createEventOverlay(root,{coalesceMs:2500,templates:'gift-subscription message = {notifications} gift notices\ngift-subscription title = {count} gifts',audioEnabled:false});
 try{
  overlay.pause();overlay.receive(signal('gift-subscription','g1','fox',10));overlay.receive(signal('gift-subscription','g2','fox',1));overlay.resume();
  expect(root.querySelector('.overlay-event-message')?.textContent).toBe('2 gift notices');
  expect(root.querySelector('.overlay-event-heading')?.textContent).toBe('Gift subscriptions');
  overlay.clear();overlay.pause();overlay.receive(signal('gift-subscription','g1','fox',10));overlay.resume();
  expect(overlay.snapshot()?.values?.notifications).toBeUndefined();
  expect(root.querySelector('.overlay-event-heading')?.textContent).toBe('10 gifts');
 }finally{overlay.dispose();}
});
