import {expect,it,vi} from 'vitest';
import {createEngagementWidget} from '../src/engagement-widget';
import {createStreamStatusWidget} from '../src/stream-status';
import {createPinnedMessageWidget} from '../src/pinned-message';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {SocialSignalV1} from '@myrqyry/chatbus';
const base=(type:SocialSignalV1['event']['type'],time=1000):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'live'},event:{type,occurredAtMs:time,receivedAtMs:time}});
const goal=(current=5,time=1000):SocialSignalV1=>({...base('goal',time),engagement:{kind:'goal',id:'g',phase:'progress',title:'Goal',current,target:10}});
const stream=(live=true,time=1000):SocialSignalV1=>({...base(live?'stream-online':'stream-offline',time),stream:{live,id:'s',title:'Night stream'}});
const pin=(id='p',time=1000):SocialSignalV1=>({...base('message-pin',time),source:{...base('message-pin').source,origin:'replay'},pin:{phase:'set',messageId:id,username:'Fox',text:'A useful message'}});
it('shares one dim deadline timer and does not wake on duplicate provider observations',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const root=document.createElement('div'),g=createEngagementWidget(root,{goal:true,compact:true,dimAfterSeconds:5}),s=createStreamStatusWidget(root,{enabled:true,compact:true,dimAfterSeconds:5}),p=createPinnedMessageWidget(root,{enabled:true,compact:true,dimAfterSeconds:5});
 try{
  g.receive(goal());s.receive(stream());p.receive(pin());
  const cards=Array.from(root.querySelectorAll<HTMLElement>('[data-widget-compact=true]'));expect(cards).toHaveLength(3);
  expect(vi.getTimerCount()).toBe(2); // one pin lease and one shared dim deadline
  vi.advanceTimersByTime(4000);g.receive(goal(5,5000));s.receive(stream(true,5000));p.receive(pin('p',5000));
  vi.advanceTimersByTime(1000);expect(cards.every(c=>c.dataset.widgetDimmed==='true')).toBe(true);
  expect(vi.getTimerCount()).toBe(1);
  g.receive(goal(6,6001));expect(cards[0]?.dataset.widgetDimmed).toBe('false');
  expect(cards[0]?.querySelector('progress')?.value).toBe(6);
  expect(cards[1]?.dataset.widgetDimmed).toBe('true');
  p.receive(pin('new',6001));expect(cards[2]?.dataset.widgetDimmed).toBe('false');
  s.receive(stream(false,6001));expect(cards[1]?.dataset.widgetDimmed).toBe('false');
  for(const w of [g,s,p])w.configure({compact:false,dimAfterSeconds:0});
  expect(root.querySelectorAll('[data-widget-compact=true],[data-widget-dimmed=true]')).toHaveLength(0);
  expect(vi.getTimerCount()).toBe(1);
 }finally{g.dispose();s.dispose();p.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
});
it('leaves polls full size and terminal goals bright, retires pending deadline on source removal',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const root=document.createElement('div'),g=createEngagementWidget(root,{goal:true,poll:true,compact:true,dimAfterSeconds:5});
 try{
  g.receive(goal());g.receive({...base('poll'),engagement:{kind:'poll',id:'p',phase:'begin',title:'Choice'}});
  expect(root.querySelector('[data-kind=poll]')?.hasAttribute('data-widget-compact')).toBe(false);
  vi.advanceTimersByTime(5000);
  expect(root.querySelector('[data-kind=goal]')?.getAttribute('data-widget-dimmed')).toBe('true');
  const ended=goal(10,6000);g.receive({...ended,engagement:{...ended.engagement!,phase:'end',achieved:true}});
  expect(root.querySelector('[data-kind=goal]')?.getAttribute('data-widget-dimmed')).toBe('false');
  g.retainSources(new Set());expect(vi.getTimerCount()).toBe(0);
 }finally{g.dispose();vi.useRealTimers();}
});
it('round trips optional presentation independently',()=>{
 const v=normalizeOptions({eventWidgetCompact:true,eventWidgetDimAfter:15});
 expect(readOptions(writeOptions(v,'events'),'events')).toMatchObject({eventWidgetCompact:true,eventWidgetDimAfter:15});
 expect(readOptions(writeOptions(v,'chat'),'chat')).toMatchObject({eventWidgetCompact:false,eventWidgetDimAfter:0});
});
