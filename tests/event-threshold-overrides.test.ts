import {expect,it,vi} from 'vitest';
import {createEventOverlay,createEventQueue} from '../src/events';
import {parseEventOverrides,resolveEventVisual,EVENT_VISUAL_DEFAULT} from '../src/event-overrides';
import {sampleSocialSignal} from '../demo/sample-events';
import {createEventOverridesEditor} from '../demo/event-overrides-editor';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
const rules=parseEventOverrides([
 {kind:'cheer',settings:{sound:'bell',durationMs:1000}},
 {kind:'cheer',minCount:500,settings:{accent:'rose',durationMs:2000}},
 {kind:'cheer',minCount:100,settings:{accent:'mint',durationMs:1500}},
 {kind:'cheer',minCount:500,settings:{accent:'violet',durationMs:2500}},
 {kind:'gift-subscription',tier:'3',settings:{sound:'bell'}},
 {kind:'gift-subscription',tier:'3',minCount:5,settings:{durationMs:3000}},
 {kind:'donation',minCount:100,settings:{accent:'amber',durationMs:4000}},
]);
it('uses highest qualifying typed threshold, later ties, and tier inheritance',()=>{
 expect(resolveEventVisual(EVENT_VISUAL_DEFAULT,rules,'cheer',undefined,500)).toMatchObject({accent:'violet',sound:'bell',durationMs:2500});
 expect(resolveEventVisual(EVENT_VISUAL_DEFAULT,rules,'cheer',undefined,499)).toMatchObject({accent:'mint',durationMs:1500});
 expect(resolveEventVisual(EVENT_VISUAL_DEFAULT,rules,'cheer')).toMatchObject({accent:'theme',durationMs:1000});
 expect(resolveEventVisual(EVENT_VISUAL_DEFAULT,rules,'gift-subscription','3000',5)).toMatchObject({sound:'bell',durationMs:3000});
});
it('rejects invalid threshold targets rather than turning them into unconditional rules; clamps duration and roundtrips',()=>{
 expect(parseEventOverrides([{kind:'follow',minCount:2,settings:{accent:'rose'}},{kind:'cheer',minCount:-1,settings:{accent:'rose'}},{kind:'raid',minCount:1.5,settings:{accent:'rose'}}])).toEqual([]);
 const valid=parseEventOverrides([{kind:'raid',minCount:0,settings:{durationMs:99999}}]);
 expect(valid).toEqual([{kind:'raid',minCount:0,settings:{durationMs:30000}}]);
 const options=normalizeOptions({eventOverrides:JSON.stringify(rules)});
 expect(readOptions(writeOptions(options,'events'),'events').eventOverrides).toBe(options.eventOverrides);
});
it('never compares fiat donations or unrelated count evidence to a Kicks threshold',()=>{
 let now=0;const q=createEventQueue({now:()=>now,durationMs:1000,overrides:rules});
 q.receive(sampleSocialSignal(1,'donation'));expect(q.duration()).toBe(1000);
 const gift={...sampleSocialSignal(2,'donation'),source:{platform:'kick' as const},kickGift:{amount:100}};
 q.receive(gift);now=1000;q.advance();expect(q.duration()).toBe(4000);
 q.receive({...gift,event:{...gift.event,id:'wrong'},source:{platform:'tiktok'},measurements:{count:999}});
 now=5000;q.advance();expect(q.duration()).toBe(1000);
});
it('uses resolved dwell for progress, pause, resume, replay and queued alerts',()=>{
 vi.useFakeTimers();const root=document.createElement('div');
 const overlay=createEventOverlay(root,{durationMs:1000,overrides:rules,showProgress:true,exit:'none',audioEnabled:false});
 try{
  overlay.receive({...sampleSocialSignal(1,'cheer'),measurements:{bits:500}});
  overlay.receive(sampleSocialSignal(2,'follow'));
  const bar=()=>root.querySelector<HTMLElement>('.overlay-event-progress')!;
  expect(bar().style.animationDuration).toBe('2500ms');
  vi.advanceTimersByTime(500);overlay.pause();expect(bar().style.transform).toBe('scaleX(0.8)');
  vi.advanceTimersByTime(10000);overlay.resume();
  overlay.configure({durationMs:3000});expect(bar().style.animationDuration).toBe('2500ms');
  vi.advanceTimersByTime(1999);expect(overlay.snapshot()?.kind).toBe('cheer');
  vi.advanceTimersByTime(1);expect(overlay.snapshot()?.kind).toBe('follow');expect(bar().style.animationDuration).toBe('3000ms');
  overlay.replayLast();vi.advanceTimersByTime(2999);expect(overlay.snapshot()?.kind).toBe('follow');
  vi.advanceTimersByTime(1);expect(overlay.snapshot()).toBeNull();
 }finally{overlay.dispose();vi.useRealTimers();}
});
it('editor exposes only the applicable typed threshold, saves duration and removes threshold when kind changes',()=>{
 let value='';const editor=createEventOverridesEditor(next=>value=next);
 try{
  editor.setValue(JSON.stringify([{kind:'cheer',minCount:500,settings:{durationMs:2500}}]));
  const minimum=editor.element.querySelector<HTMLInputElement>('[aria-label="Minimum bits"]')!;
  expect(minimum.value).toBe('500');minimum.value='1000';minimum.dispatchEvent(new Event('change'));
  expect(parseEventOverrides(value)[0]?.minCount).toBe(1000);
  const kind=editor.element.querySelector<HTMLSelectElement>('[aria-label="Event type"]')!;kind.value='follow';kind.dispatchEvent(new Event('change'));
  expect(parseEventOverrides(value)).toEqual([{kind:'follow',settings:{durationMs:2500}}]);
 }finally{editor.dispose();}
});

it('updates active duration only when effective dwell changes, including paused alerts and replay',()=>{
 vi.useFakeTimers();const root=document.createElement('div');
 const overlay=createEventOverlay(root,{durationMs:1000,overrides:rules,showProgress:true,exit:'fade',exitMs:300,audioEnabled:false});
 try{
  overlay.receive({...sampleSocialSignal(1,'cheer'),measurements:{bits:500}});
  overlay.receive(sampleSocialSignal(2,'follow'));
  vi.advanceTimersByTime(500);overlay.pause();
  const bar=()=>root.querySelector<HTMLElement>('.overlay-event-progress')!;
  overlay.configure({overrides:rules.map(rule=>({...rule,settings:{...rule.settings,style:'paper'}}))});
  expect(bar().style.transform).toBe('scaleX(0.8)');
  overlay.configure({overrides:[{kind:'cheer',minCount:500,settings:{durationMs:1000}}]});
  expect(bar().style.transform).toBe('scaleX(1)');
  expect(bar().style.animationDuration).toBe('1000ms');
  overlay.resume();vi.advanceTimersByTime(1000);
  expect(root.querySelector('[data-phase=exiting]')).not.toBeNull();
  overlay.configure({overrides:[{kind:'cheer',minCount:500,settings:{durationMs:3000}}]});
  vi.advanceTimersByTime(300);expect(overlay.snapshot()?.kind).toBe('follow');
 }finally{overlay.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
});
