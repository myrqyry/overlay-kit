// @vitest-environment jsdom
import {describe,it,expect,vi} from 'vitest';
import {createEventOverlay} from '../src/events';
import {parseEventOverrides} from '../src/event-overrides';
import {readOptions,writeOptions} from '../src/options';
import type {SocialSignalV1} from '@myrqyry/chatbus';

function signal(type:'subscription'|'gift-subscription'|'raid'|'follow',count?:number):SocialSignalV1 {
 return {schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden'},actor:{platform:'twitch',displayName:'PaperMoon',username:'papermoon'},event:{type,id:type,occurredAtMs:1,receivedAtMs:1},...(count===undefined?{}:{measurements:{count}})};
}
describe('editorial print alert artwork',()=>{
 it('round trips as an alert style and override, but is not a widget style',()=>{
  const opts=readOptions('?eventStyle=editorial-print&widgetStyle=editorial-print','events');
  expect(opts.eventStyle).toBe('editorial-print');
  expect(opts.eventWidgetStyle).toBe('soft');
  expect(readOptions(writeOptions(opts,'events'),'events').eventStyle).toBe('editorial-print');
  expect(parseEventOverrides([{kind:'raid',settings:{style:'editorial-print'}}])[0]?.settings.style).toBe('editorial-print');
 });
 it('keeps the existing alert text, card and deadline while switching artwork',()=>{
  vi.useFakeTimers();
  const root=document.createElement('div'),overlay=createEventOverlay(root,{durationMs:2000,exit:'none'});
  try{
   overlay.receive(signal('subscription'));
   const card=root.querySelector<HTMLElement>('.overlay-event-alert')!,message=card.querySelector('.overlay-event-message')!;
   expect(card.dataset.editorialArtwork).toBeUndefined();
   vi.advanceTimersByTime(500);
   overlay.configure({style:'editorial-print'});
   expect(card.dataset.editorialArtwork).toBe('membership');
   expect(card.querySelector('[data-editorial-seal] path')).not.toBeNull();
   expect(card.querySelector('.overlay-event-message')).toBe(message);
   expect(message.textContent).toContain('PaperMoon');
   overlay.configure({style:'soft'});
   expect(card.dataset.editorialArtwork).toBeUndefined();
   expect(card.querySelector('[data-editorial-part]')).toBeNull();
   expect(root.querySelector('.overlay-event-alert')).toBe(card);
   vi.advanceTimersByTime(1500);
   expect(root.querySelector('.overlay-event-alert')).toBeNull();
  }finally{overlay.dispose();vi.useRealTimers();}
 });
 it('uses distinct newspaper and postal art, only real measurements, and falls back for unsupported events',()=>{
  const root=document.createElement('div'),overlay=createEventOverlay(root,{style:'editorial-print',exit:'none'});
  try{
   overlay.receive(signal('raid',24));
   let card=root.querySelector<HTMLElement>('.overlay-event-alert')!;
   expect(card.dataset.editorialArtwork).toBe('gazette');
   expect(card.querySelector('[data-editorial-pennants]')).not.toBeNull();
   expect(card.querySelector('[data-editorial-count]')?.textContent).toBe('24');
   overlay.clear();overlay.receive(signal('gift-subscription'));
   card=root.querySelector<HTMLElement>('.overlay-event-alert')!;
   expect(card.dataset.editorialArtwork).toBe('post');
   expect(card.querySelector('[data-editorial-stamp]')).not.toBeNull();
   expect(card.querySelector('[data-editorial-count]')).toBeNull();
   overlay.clear();overlay.receive(signal('follow'));
   expect(root.querySelector<HTMLElement>('.overlay-events')?.dataset.style).toBe('soft');
   expect(root.querySelector('[data-editorial-part]')).toBeNull();
  }finally{overlay.dispose();}
 });
});
