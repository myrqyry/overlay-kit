import {describe,it,expect} from 'vitest';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {createEventQueue} from '../src/events';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import {sampleSocialSignal} from '../demo/sample-events';
import {createEventOverridesEditor} from '../demo/event-overrides-editor';
const signal=(type:SocialSignalV1['event']['type'],id:string,measurements:SocialSignalV1['measurements']={}):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden'},event:{type,id,occurredAtMs:1,receivedAtMs:1},measurements});
describe('broadcast event admission and queue policy',()=>{
 it('requires evidence meeting opt-in thresholds; default accepts absent metrics',()=>{
  const q=createEventQueue({minCheerBits:100,minRaidViewers:10,minGiftCount:3});
  expect(q.receive(signal('cheer','1',{bits:99}))).toBe(false);
  expect(q.receive(signal('cheer','1',{bits:100}))).toBe(true);
  expect(q.receive(signal('raid','2'))).toBe(false);
  expect(q.receive(signal('raid','2',{count:10}))).toBe(true);
  expect(q.receive(signal('gift-subscription','3',{count:2}))).toBe(false);
  expect(q.receive(signal('gift-subscription','3',{count:3}))).toBe(true);
  expect(q.receive(signal('donation','4'))).toBe(true);
  expect(createEventQueue().receive(signal('raid','unknown'))).toBe(true);
 });
 it('priority keeps the active card, prioritizes milestones in arrival order and protects them from follow bursts',()=>{
  let now=0;const q=createEventQueue({now:()=>now,durationMs:1000,maxQueued:3,priority:true});
  q.receive(signal('follow','active'));q.receive(signal('follow','f1'));q.receive(signal('raid','r1'));q.receive(signal('subscription','s1'));q.receive(signal('follow','f2'));q.receive(signal('donation','d1'));q.receive(signal('follow','f3'));
  expect(q.snapshot()?.key).toContain('active');expect(q.pending()).toBe(3);
  for(const kind of ['raid','subscription','donation']){now+=1000;q.advance();expect(q.snapshot()?.kind).toBe(kind);}
  now+=1000;q.advance();expect(q.snapshot()).toBeNull();
 });
 it('maintains FIFO by default and applies priority changes to pending events',()=>{
  let now=0;const q=createEventQueue({now:()=>now,durationMs:1000});
  q.receive(signal('follow','a'));q.receive(signal('follow','b'));q.receive(signal('raid','r'));
  q.configure({priority:true});now+=1000;q.advance();expect(q.snapshot()?.kind).toBe('raid');
  q.configure({priority:false});now+=1000;q.advance();expect(q.snapshot()?.kind).toBe('follow');
 });
 it('round trips controls without changing defaults',()=>{
  const opts=normalizeOptions({eventPriority:true,eventMinCheerBits:100,eventMinRaidViewers:10,eventMinGiftCount:3,eventMaxQueued:12});
  expect(readOptions('?'+writeOptions(opts,'events'),'events')).toMatchObject(opts);
  expect(normalizeOptions({})).toMatchObject({eventPriority:false,eventMinCheerBits:0,eventMinRaidViewers:0,eventMinGiftCount:0,eventMaxQueued:8});
 });
 it('creates explicit synthetic kind and tier previews, including all supported kinds',()=>{
  for(const kind of ['subscription','gift-subscription','raid','follow','cheer','donation','reward-redemption'] as const){
   const s=sampleSocialSignal(20,kind,'prime');
   expect(s.event.type).toBe(kind);expect(s.event.tier).toBe('prime');expect(s.source.origin).toBe('test');
  }
  expect(sampleSocialSignal(20,'donation').measurements).toMatchObject({amount:'10.00',currency:'USD'});
 });
 it('tests the exact override kind and tier via an explicit callback',()=>{
  const tested:unknown[]=[];const editor=createEventOverridesEditor(()=>{},rule=>tested.push(rule));
  editor.setValue(JSON.stringify([{kind:'subscription',tier:'3',settings:{accent:'rose'}}]));
  editor.element.querySelector<HTMLButtonElement>('.event-override-test')!.click();
  expect(tested).toEqual([{kind:'subscription',tier:'3',settings:{accent:'rose'}}]);
 });
});
