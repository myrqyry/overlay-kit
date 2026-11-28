import {describe,it,expect,vi} from 'vitest';
import {createEventOverlay} from '../src/events';
import {createEventMaterial,widgetArrival,widgetCompletion} from '../src/event-appearance';
import {EVENT_ENTRANCES,EVENT_EXITS,parseEventOverrides} from '../src/event-overrides';
import {readOptions,writeOptions} from '../src/options';
import type {SocialSignalV1} from '@myrqyry/chatbus';
const signal:SocialSignalV1={schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden'},event:{type:'follow',id:'f',occurredAtMs:1,receivedAtMs:1}};
describe('shared event appearance',()=>{
 it('exposes shared CSS motion and materials through URL and overrides',()=>{
  expect(EVENT_ENTRANCES).toContain('soft-land');expect(EVENT_ENTRANCES).toContain('prism-reveal');
  expect(EVENT_EXITS).toContain('float-away');expect(EVENT_EXITS).toContain('color-drain');
  const v=readOptions('?eventStyle=holo-foil&eventMotion=prism-reveal&eventExit=float-away&widgetStyle=phosphor&widgetMotion=soft-land&widgetExit=color-drain','events');
  expect(v).toMatchObject({eventStyle:'holo-foil',eventMotion:'prism-reveal',eventExit:'float-away',eventWidgetStyle:'phosphor',eventWidgetMotion:'soft-land',eventWidgetExit:'color-drain'});
  expect(readOptions(writeOptions(v,'events'),'events')).toEqual(v);
  expect(parseEventOverrides([{kind:'raid',settings:{style:'ink-wash',motion:'soft-land',exit:'afterglow'}}])[0]?.settings).toEqual({style:'ink-wash',motion:'soft-land',exit:'afterglow'});
 });
 it('mounts at most one shared filter resource and releases it on appearance change and disposal',()=>{
  const host=document.createElement('div'),m=createEventMaterial(host);
  m.configure('holo-foil');const resource=host.querySelector('[data-wall-foil-resource]');
  expect(resource).not.toBeNull();m.configure('holo-foil');expect(host.querySelector('[data-wall-foil-resource]')).toBe(resource);
  m.configure('ink-wash');expect(host.querySelector('[data-wall-foil-resource]')).toBeNull();expect(host.querySelector('[data-wall-ink-resource]')).not.toBeNull();
  m.configure('phosphor');expect(host.dataset.chatStyle).toBe('phosphor');expect(host.querySelector('svg')).toBeNull();
  m.dispose();expect(host.dataset.chatStyle).toBeUndefined();
 });
 it('keeps live card identity and wall filter resource across alerts',()=>{
  vi.useFakeTimers();
  const root=document.createElement('div'),o=createEventOverlay(root,{style:'holo-foil',durationMs:500,exit:'none'});
  try{
   o.receive(signal);const card=root.querySelector('.overlay-event-alert'),backing=card?.querySelector('.overlay-event-backing'),resource=root.querySelector('[data-wall-foil-resource]');
   expect(resource).not.toBeNull();expect(backing?.getAttribute('aria-hidden')).toBe('true');o.configure({accent:'rose'});expect(root.querySelector('.overlay-event-alert')).toBe(card);expect(card?.querySelector('.overlay-event-backing')).toBe(backing);
   o.receive({...signal,event:{...signal.event,id:'g'}});vi.advanceTimersByTime(500);
   expect(root.querySelector('[data-wall-foil-resource]')).toBe(resource);
  }finally{o.dispose();expect(root.querySelector('svg')).toBeNull();vi.useRealTimers();}
 });
 it('assigns shared keyframes to widgets only at arrival and completion',()=>{
  const card=document.createElement('section');
  widgetArrival(card,{motion:'soft-land',motionMs:300});
  expect(card.style.getPropertyValue('--widget-animation')).toBe('chat-in-soft-land');
  widgetCompletion(card,{exit:'color-drain',exitMs:400});
  expect(card.style.getPropertyValue('--widget-animation')).toBe('wall-out-color-drain');
  expect(card.style.getPropertyValue('--widget-delay')).toBe('4600ms');
 });
});
