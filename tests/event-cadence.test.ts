import {expect,it,vi} from 'vitest';
import {createEventQueue,createEventOverlay} from '../src/events';
import {sampleSocialSignal} from '../demo/sample-events';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
const follow=(n:number,id='viewer',channel='garden')=>({...sampleSocialSignal(n,'follow'),source:{platform:'twitch' as const,channelName:channel,origin:'live' as const},actor:{platform:'twitch' as const,id,username:'fox'}});
it('suppresses repeated identified followers per room, independently of event IDs, but not other alert kinds',()=>{
 const q=createEventQueue({dedupeFollows:true});
 expect(q.receive(follow(1))).toBe(true);
 expect(q.receive(follow(2))).toBe(false);
 expect(q.receive(follow(3,'other'))).toBe(true);
 expect(q.receive(follow(4,'viewer','other'))).toBe(true);
 expect(q.receive({...follow(5),actor:{platform:'twitch',username:'fox'}})).toBe(true);
 expect(q.receive({...follow(6),event:{...follow(6).event,type:'subscription'}})).toBe(true);
 q.clear();expect(q.receive(follow(7))).toBe(true);
});
it('does not consume follow identity on rejected admission, bounds LRU and resets on toggle',()=>{
 const q=createEventQueue({dedupeFollows:true,priority:true,maxQueued:1});
 q.receive(sampleSocialSignal(10000,'raid'));q.receive(sampleSocialSignal(10001,'subscription'));
 expect(q.receive(follow(1))).toBe(false);
 q.configure({priority:false});expect(q.receive(follow(2))).toBe(true);
 for(let i=0;i<1023;i++)q.receive(follow(i+10,'id'+i));
 expect(q.receive(follow(2000))).toBe(false);
 q.receive(follow(2001,'extra'));
 expect(q.receive(follow(2002,'id0'))).toBe(true);
 q.configure({dedupeFollows:false});q.configure({dedupeFollows:true});
 expect(q.receive(follow(2003))).toBe(true);
});
it('schedules a gap after exit, retains waiting alerts and pauses the gap clock',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const root=document.createElement('div'),o=createEventOverlay(root,{durationMs:250,exit:'none',gapMs:500,priority:true});
 try{
  o.receive(sampleSocialSignal(1,'follow'));o.receive(sampleSocialSignal(2,'follow'));o.receive(sampleSocialSignal(3,'raid'));
  vi.advanceTimersByTime(250);expect(o.snapshot()).toBeNull();expect(o.state().pending).toBe(2);
  expect(root.querySelector('.overlay-event-alert')).toBeNull();
  vi.advanceTimersByTime(200);o.pause();vi.advanceTimersByTime(1000);
  expect(o.snapshot()).toBeNull();o.resume();vi.advanceTimersByTime(299);expect(o.snapshot()).toBeNull();
  vi.advanceTimersByTime(1);expect(o.snapshot()?.kind).toBe('raid');
  vi.advanceTimersByTime(250);expect(o.snapshot()).toBeNull();
  o.configure({gapMs:0});expect(o.snapshot()?.kind).toBe('follow');
 }finally{o.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
});
it('does not run an idle timer, queues arrivals during remaining gap, and explicit replay bypasses it',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const o=createEventOverlay(document.createElement('div'),{durationMs:250,exit:'none',gapMs:500});
 try{
  o.receive(sampleSocialSignal(1,'follow'));vi.advanceTimersByTime(250);
  expect(vi.getTimerCount()).toBe(0);
  vi.advanceTimersByTime(100);o.receive(sampleSocialSignal(2,'raid'));expect(o.snapshot()).toBeNull();
  expect(o.replayLast()).toBe(true);expect(o.snapshot()?.kind).toBe('follow');
  vi.advanceTimersByTime(250);vi.advanceTimersByTime(500);expect(o.snapshot()?.kind).toBe('raid');
 }finally{o.dispose();vi.useRealTimers();}
});
it('starts gap after the outgoing animation and preserves default behavior',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const o=createEventOverlay(document.createElement('div'),{durationMs:250,exit:'fade',exitMs:300,gapMs:300});
 try{
  o.receive(sampleSocialSignal(1,'follow'));o.receive(sampleSocialSignal(2,'raid'));
  vi.advanceTimersByTime(250);expect(o.snapshot()?.kind).toBe('follow');
  vi.advanceTimersByTime(300);expect(o.snapshot()).toBeNull();
  vi.advanceTimersByTime(299);expect(o.snapshot()).toBeNull();
  vi.advanceTimersByTime(1);expect(o.snapshot()?.kind).toBe('raid');
 }finally{o.dispose();vi.useRealTimers();}
 const v=normalizeOptions({eventDedupeFollows:true,eventGapMs:700});
 expect(readOptions(writeOptions(v,'events'),'events')).toMatchObject({eventDedupeFollows:true,eventGapMs:700});
 expect(readOptions(writeOptions(v,'chat'),'chat')).toMatchObject({eventDedupeFollows:false,eventGapMs:0});
});
