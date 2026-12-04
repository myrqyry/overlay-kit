import {expect,it,vi} from 'vitest';
import {createEventOverlay} from '../src/events';
import {sampleSocialSignal} from '../demo/sample-events';
it('records the last 25 original presentations with timestamps, not receipts, repeats or replays',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const o=createEventOverlay(document.createElement('div'),{durationMs:250,exit:'none'});
 try{
  o.receive(sampleSocialSignal(1,'follow'));o.receive(sampleSocialSignal(2,'raid'));
  expect(o.state().history).toHaveLength(1);
  expect(o.state().history[0]).toMatchObject({kind:'follow',shownAtMs:1000});
  vi.advanceTimersByTime(250);
  expect(o.state().history[0]).toMatchObject({kind:'raid',shownAtMs:1250});
  o.replayLast();expect(o.state().history).toHaveLength(2);
  vi.advanceTimersByTime(250);
  for(let i=3;i<=30;i++){o.receive(sampleSocialSignal(i,'follow'));vi.advanceTimersByTime(250);}
  const history=o.state().history;
  expect(history).toHaveLength(25);
  expect(history[0]!.shownAtMs).toBeGreaterThan(history[24]!.shownAtMs);
  expect(new Set(history.map(x=>x.id)).size).toBe(25);
  expect(o.replayHistory(history[24]!.id)).toBe(true);
  expect(o.snapshot()?.message).toBe(history[24]!.message);
  expect(o.state().history).toEqual(history);
 }finally{o.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
});
it('selective replay never preempts active cards, preserves paused pending alerts, and rejects stale IDs after clear',()=>{
 vi.useFakeTimers();
 const o=createEventOverlay(document.createElement('div'),{durationMs:250,exit:'none'});
 try{
  o.receive(sampleSocialSignal(1,'follow'));const id=o.state().history[0]!.id;
  o.receive(sampleSocialSignal(2,'raid'));
  expect(o.replayHistory(id)).toBe(false);expect(o.snapshot()?.kind).toBe('follow');
  vi.advanceTimersByTime(250);o.pause();o.receive(sampleSocialSignal(3,'cheer'));o.skip();
  expect(o.state()).toMatchObject({active:false,paused:true,pending:1});
  expect(o.replayHistory(id)).toBe(true);
  expect(o.state()).toMatchObject({active:true,paused:true,pending:1});
  o.skip();o.resume();expect(o.snapshot()?.kind).toBe('cheer');
  o.clear();expect(o.state().history).toEqual([]);
  o.receive(sampleSocialSignal(4,'follow'));vi.advanceTimersByTime(250);
  expect(o.replayHistory(id)).toBe(false);
  expect(o.replayHistory(99999)).toBe(false);
 }finally{o.dispose();vi.useRealTimers();}
});
it('history snapshots are independent of caller mutation and current templates are used for replay',()=>{
 vi.useFakeTimers();
 const root=document.createElement('div'),o=createEventOverlay(root,{durationMs:250,exit:'none'});
 try{
  o.receive(sampleSocialSignal(1,'follow'));const h=o.state().history[0]!;
  const original=h.message;h.message='tampered';
  expect(o.state().history[0]?.message).toBe(original);
  vi.advanceTimersByTime(250);
  o.configure({templates:'follow message = Welcome again'});
  expect(o.replayHistory(h.id)).toBe(true);
  expect(root.querySelector('.overlay-event-message')?.textContent).toBe('Welcome again');
  expect(o.state().history[0]?.message).toBe(original);
 }finally{o.dispose();vi.useRealTimers();}
});
