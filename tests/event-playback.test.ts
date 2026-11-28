import {describe,it,expect,vi} from 'vitest';
import {createEventOverlay} from '../src/events';
import {sampleSocialSignal} from '../demo/sample-events';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
describe('event playback controls',()=>{
 it('freezes active dwell and resumes remaining time; replay does not consume pending alerts',()=>{
  vi.useFakeTimers();
  const root=document.createElement('div'),overlay=createEventOverlay(root,{durationMs:1000,exit:'none',showProgress:true});
  try{
   overlay.receive(sampleSocialSignal(1,'follow'));overlay.receive(sampleSocialSignal(2,'raid'));
   const card=root.querySelector('.overlay-event-alert')!,progress=card.querySelector<HTMLElement>('.overlay-event-progress')!;
   vi.advanceTimersByTime(400);overlay.pause();
   expect(overlay.state()).toMatchObject({paused:true,active:true,pending:1,canReplay:true});
   expect(progress.style.animationPlayState).toBe('paused');
   expect(progress.style.animationName).toBe('none');
   expect(progress.style.transform).toBe('scaleX(0.6)');
   vi.advanceTimersByTime(5000);expect(root.querySelector('.overlay-event-alert')).toBe(card);
   expect(vi.getTimerCount()).toBe(0);
   overlay.resume();expect(progress.style.animationPlayState).toBe('running');
   expect(progress.style.animationDelay).toBe('-400ms');expect(progress.style.transform).toBe('');
   vi.advanceTimersByTime(599);expect(root.querySelector('.overlay-event-alert')).toBe(card);
   vi.advanceTimersByTime(1);expect(overlay.snapshot()?.kind).toBe('raid');
   overlay.receive(sampleSocialSignal(3,'cheer'));overlay.replayLast();
   expect(overlay.snapshot()?.kind).toBe('raid');expect(overlay.state().pending).toBe(1);
   vi.advanceTimersByTime(1000);expect(overlay.snapshot()?.kind).toBe('cheer');
  }finally{overlay.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
 });
 it('holds arrivals while paused and skips exit immediately without consuming the next waiting item when paused',()=>{
  vi.useFakeTimers();
  const root=document.createElement('div'),overlay=createEventOverlay(root,{durationMs:1000,exit:'fade',exitMs:300});
  try{
   overlay.pause();overlay.receive(sampleSocialSignal(1,'follow'));overlay.receive(sampleSocialSignal(2,'raid'));
   expect(overlay.state()).toMatchObject({paused:true,active:false,pending:2,canReplay:false});
   overlay.resume();vi.advanceTimersByTime(1000);
   expect(root.querySelector('[data-phase=exiting]')).not.toBeNull();
   overlay.pause();overlay.skip();expect(overlay.state()).toMatchObject({active:false,pending:1,paused:true});
   vi.advanceTimersByTime(500);expect(overlay.snapshot()).toBeNull();
   overlay.replayLast();expect(overlay.snapshot()?.kind).toBe('follow');expect(overlay.state().pending).toBe(1);
   overlay.skip();overlay.resume();expect(overlay.snapshot()?.kind).toBe('raid');
   overlay.clear();expect(overlay.state()).toMatchObject({paused:false,active:false,pending:0,canReplay:false});
  }finally{overlay.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
 });
 it('adds progress mid-alert with elapsed time, preserves its node on unrelated edits and resets only on duration changes',()=>{
  vi.useFakeTimers();
  const root=document.createElement('div'),overlay=createEventOverlay(root,{durationMs:1000,exit:'fade',exitMs:300});
  try{
   overlay.receive(sampleSocialSignal(1));vi.advanceTimersByTime(250);
   overlay.configure({showProgress:true});
   const bar=root.querySelector<HTMLElement>('.overlay-event-progress')!;
   expect(bar.style.animationDelay).toBe('-250ms');
   overlay.configure({fontSize:44});expect(root.querySelector('.overlay-event-progress')).toBe(bar);
   overlay.configure({durationMs:2000});expect(root.querySelector<HTMLElement>('.overlay-event-progress')?.style.animationDuration).toBe('2000ms');
   vi.advanceTimersByTime(2000);expect(root.querySelector('[data-phase=exiting]')).not.toBeNull();
   overlay.configure({durationMs:3000});vi.advanceTimersByTime(300);expect(overlay.snapshot()).toBeNull();
   expect(overlay.replayLast()).toBe(true);expect(overlay.snapshot()).not.toBeNull();
  }finally{overlay.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
 });
 it('round trips progress setting and defaults to off',()=>{
  expect(normalizeOptions({}).eventShowProgress).toBe(false);
  const opts=normalizeOptions({eventShowProgress:true});
  expect(readOptions('?'+writeOptions(opts,'events'),'events').eventShowProgress).toBe(true);
 });
});
