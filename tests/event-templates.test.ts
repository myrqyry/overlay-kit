import {describe,it,expect,vi} from 'vitest';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {parseEventTemplates,serializeEventTemplates,applyEventTemplate} from '../src/event-templates';
import {formatSocialAlert,createEventOverlay} from '../src/events';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
const signal=(id='one',count?:number):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden'},event:{type:'raid',id,occurredAtMs:1,receivedAtMs:1},actor:{platform:'twitch',username:'fox',displayName:'Fox'},measurements:count===undefined?{}:{count},message:{id:'message',text:'<img src=x> Great stream!'}});
const rules='raid title = Welcome, {viewer}!\nraid message = {viewer} brought {count} to {channel}.';
describe('safe event text templates',()=>{
 it('validates bounded rules, duplicate precedence and placeholders',()=>{
  const parsed=parseEventTemplates(rules+'\nraid title = Hey {viewer}\nraid message = {unknown}\ninvalid title = hi');
  expect(parsed.errors).toHaveLength(2);
  expect(parsed.rules).toHaveLength(2);
  expect(serializeEventTemplates(rules+'\nraid title = Hey {viewer}')).toContain('raid title = Hey {viewer}');
  const alert=formatSocialAlert(signal('one',42))!;
  expect(applyEventTemplate(alert,parsed.rules)).toMatchObject({title:'Hey Fox',message:'Fox brought 42 to garden.'});
 });
 it('falls back to original wording when missing fields, preserves zero, and never interpolates inserted text again',()=>{
  const parsed=parseEventTemplates(rules).rules;
  expect(applyEventTemplate(formatSocialAlert(signal())!,parsed).message).toBe('Fox raided the channel!');
  expect(applyEventTemplate(formatSocialAlert(signal('one',0))!,parsed).message).toContain('0');
  const data=signal('one',42);data.actor!.displayName='{count}';
  expect(applyEventTemplate(formatSocialAlert(data)!,parsed).title).toBe('Welcome, {count}!');
 });
 it('updates active and queued cards without restart or duration extension, shows only source-supplied quotes',()=>{
  vi.useFakeTimers();
  const root=document.createElement('div'),overlay=createEventOverlay(root,{durationMs:1000,exit:'none',templates:rules});
  try{
   overlay.receive(signal('one',42));const card=root.querySelector('.overlay-event-alert');
   expect(root.querySelector('.overlay-event-quote')).toBeNull();
   const two=signal('two');delete two.message;overlay.receive(two);
   vi.advanceTimersByTime(500);
   overlay.configure({showQuote:true,templates:'raid title = Hi {viewer}'});
   expect(root.querySelector('.overlay-event-alert')).toBe(card);
   expect(root.querySelector('.overlay-event-heading')?.textContent).toBe('Hi Fox');
   expect(root.querySelector('.overlay-event-quote')?.textContent).toBe('<img src=x> Great stream!');
   expect(root.querySelector('img')).toBeNull();
   vi.advanceTimersByTime(500);
   expect(root.querySelector('.overlay-event-alert')).not.toBe(card);
   expect(root.querySelector('.overlay-event-heading')?.textContent).toBe('Hi Fox');
   expect(root.querySelector('.overlay-event-quote')).toBeNull();
   vi.advanceTimersByTime(1000);
   expect(root.querySelector('.overlay-event-alert')).toBeNull();
  }finally{overlay.dispose();vi.useRealTimers();}
 });
 it('round trips opt-in rules and quote flag',()=>{
  const opts=normalizeOptions({eventTemplates:rules,eventShowQuote:true});
  expect(readOptions('?'+writeOptions(opts,'events'),'events')).toMatchObject({eventTemplates:rules,eventShowQuote:true});
  expect(normalizeOptions({})).toMatchObject({eventTemplates:'',eventShowQuote:false});
 });
});
