import {expect,it,vi} from 'vitest';
import {createEngagementWidget} from '../src/engagement-widget';
import {createHypeTrainWidget} from '../src/hype-train-widget';
import {createPinnedMessageWidget} from '../src/pinned-message';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {SocialSignalV1,EngagementEvidence} from '@myrqyry/chatbus';
const signal=(type:SocialSignalV1['event']['type'],time=1000):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'live'},event:{type,occurredAtMs:time,receivedAtMs:time}});
const poll=(phase:EngagementEvidence['phase']='begin',expiry:number|undefined=11000,time=1000):SocialSignalV1=>({...signal('poll',time),engagement:{kind:'poll',id:'p',phase,title:'Choice',expiresAtMs:expiry,choices:[{id:'a',title:'A',votes:2}]}});
const train=():SocialSignalV1=>({...signal('hype-train'),hypeTrain:{id:'h',phase:'begin',level:1,total:100,progress:10,goal:50,expiresAtMs:11000}});
const pin=(time=1000):SocialSignalV1=>({...signal('message-pin',time),source:{platform:'twitch',channelName:'garden',origin:'replay'},pin:{phase:'set',messageId:'p',username:'Fox',text:'Hello'}});
const label=(root:HTMLElement)=>root.querySelector('.widget-countdown-label')?.textContent;
it('shares one active countdown tick across widgets and retires it independently of expiry timers',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const root=document.createElement('div'),p=createEngagementWidget(root,{poll:true,countdown:true}),h=createHypeTrainWidget(root,{enabled:true,countdown:true}),m=createPinnedMessageWidget(root,{enabled:true,countdown:true});
 try{
  p.receive(poll());h.receive(train());m.receive(pin());
  expect(root.querySelectorAll('.widget-countdown')).toHaveLength(3);
  expect(vi.getTimerCount()).toBe(4); // three existing expiry timers, one shared display tick
  expect(root.textContent).toContain('Time remaining · 0:10');
  expect(root.textContent).toContain('Display time remaining · 1:30');
  const row=root.querySelector('[data-kind=poll] .widget-countdown');
  vi.advanceTimersByTime(3000);
  expect(row?.textContent).toContain('0:07');expect(root.querySelector('[data-kind=poll] .widget-countdown')).toBe(row);
  expect(row?.querySelector<HTMLElement>('.widget-countdown-fill')?.style.transform).toBe('scaleX(0.7)');
  p.configure({countdown:false});h.configure({countdown:false});m.configure({countdown:false});
  expect(root.querySelectorAll('.widget-countdown')).toHaveLength(0);expect(vi.getTimerCount()).toBe(3);
 }finally{p.dispose();h.dispose();m.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
});
it('preserves provider lifecycle at zero and excludes unknown deadlines and locked predictions',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const root=document.createElement('div'),p=createEngagementWidget(root,{poll:true,prediction:true,countdown:true});
 try{
  p.receive(poll());vi.advanceTimersByTime(10000);
  expect(label(root)).toContain('Deadline reached');expect(root.querySelector('[data-kind=poll]')?.getAttribute('data-phase')).toBe('begin');
  expect(vi.getTimerCount()).toBe(1);
  p.receive({...signal('prediction',11001),engagement:{kind:'prediction',id:'b',phase:'lock',expiresAtMs:20000}});
  expect(root.querySelector('[data-kind=prediction] .widget-countdown')).toBeNull();
  p.receive(poll('end',11000,11002));expect(label(root)).toBeUndefined();
  p.clear();const unknown=poll();delete unknown.engagement!.expiresAtMs;p.receive(unknown);
  expect(label(root)).toBeUndefined();
 }finally{p.dispose();vi.useRealTimers();}
});
it('retains the initial observation window across progress and refreshes the displayed expiry',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const root=document.createElement('div'),p=createEngagementWidget(root,{poll:true,countdown:true});
 try{
  p.receive(poll());vi.advanceTimersByTime(4000);p.receive(poll('progress',11000,5000));
  expect(label(root)).toContain('0:06');
  expect(root.querySelector<HTMLElement>('.widget-countdown-fill')?.style.transform).toBe('scaleX(0.6)');
  p.receive(poll('progress',21000,5001));
  expect(label(root)).toContain('0:16');
  expect(root.querySelector<HTMLElement>('.widget-countdown-fill')?.style.transform).toBe('scaleX(0.8)');
  p.retainSources(new Set());expect(vi.getTimerCount()).toBe(0);
 }finally{p.dispose();vi.useRealTimers();}
});
it('uses only an opt-in Events URL flag',()=>{
 const o=normalizeOptions({eventWidgetCountdown:true});
 expect(readOptions(writeOptions(o,'events'),'events').eventWidgetCountdown).toBe(true);
 expect(readOptions(writeOptions(o,'chat'),'chat').eventWidgetCountdown).toBe(false);
});
it('accepts corrected Hype Train expiry even when level and progress are unchanged',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const root=document.createElement('div'),h=createHypeTrainWidget(root,{enabled:true,countdown:true});
 try{
  const s=train();h.receive(s);
  expect(h.receive({...s,hypeTrain:{...s.hypeTrain!,expiresAtMs:21000}})).toBe(true);
  expect(label(root)).toContain('0:20');
 }finally{h.dispose();vi.useRealTimers();}
});
it('does not reset an unchanged pin lease bar on duplicate content and refreshes a renewed lease',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const root=document.createElement('div'),m=createPinnedMessageWidget(root,{enabled:true,countdown:true});
 try{
  const original=pin();const kick={...original,source:{...original.source,platform:'kick' as const,origin:'live' as const},pin:{...original.pin!,expiresAtMs:11000}};
  m.receive(kick);vi.advanceTimersByTime(4000);
  m.receive({...kick,event:{...kick.event,occurredAtMs:5000}});
  expect(root.querySelector<HTMLElement>('.widget-countdown-fill')?.style.transform).toBe('scaleX(0.6)');
  m.clear();m.receive(pin(5000));vi.advanceTimersByTime(10000);m.receive(pin(15000));
  expect(label(root)).toContain('1:30');
  expect(root.querySelector<HTMLElement>('.widget-countdown-fill')?.style.transform).toBe('scaleX(1)');
 }finally{m.dispose();vi.useRealTimers();}
});
