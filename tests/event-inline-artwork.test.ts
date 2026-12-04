import {expect,it,vi} from 'vitest';
import {createEventOverlay,formatSocialAlert} from '../src/events';
import {fromChatbusSignal} from '../src/live';
import {createPinnedMessageWidget} from '../src/pinned-message';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {ChatEvent} from '@myrqyry/chatbus';
import {createPinInlineEvidence,type RichSocialSignal} from '../src/event-inline-evidence';
const art={id:'1',code:'Wave',provider:'twitch' as const,url:'https://example.invalid/wave.png',zeroWidth:false,animated:false};
const message={id:'m1',timestamp:1000,platform:'twitch' as const,channelName:'garden',user:{platform:'twitch' as const,username:'fox'},text:'Hi Wave 👩‍🚀',fragments:[{type:'text' as const,text:'Hi '},{type:'emote' as const,text:'Wave',emote:art,overlays:[],modifiers:[]},{type:'text' as const,text:' 👩‍🚀'}]};
const event:ChatEvent={type:'subscription',platform:'twitch',channelName:'garden',timestamp:1000,id:'sub',message};
it('preserves explicit normalized evidence only for the matching bounded quote or pin',()=>{
 const signal=fromChatbusSignal(event,1000).signal;
 expect(signal.quoteParts?.[1]).toMatchObject({type:'emote',text:'Wave',art:{id:'1',url:art.url}});
 expect(formatSocialAlert(signal)?.quoteParts).toHaveLength(3);
 const pin=fromChatbusSignal({...event,type:'message-pin',data:{messageId:'m1',text:message.text,username:'fox'}},1000).signal;
 expect(pin.pinParts).toHaveLength(3);
 expect(fromChatbusSignal({...event,type:'message-pin',data:{messageId:'different',text:message.text,username:'fox'}},1000).signal.pinParts).toBeUndefined();
 expect(fromChatbusSignal({...event,message:{...message,text:'unrelated'}},1000).signal.quoteParts).toBeUndefined();
});
it('renders selected Unicode and provider art in actual quotes, falls back on errors and replays safely',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const root=document.createElement('div'),o=createEventOverlay(root,{showQuote:true,inlineArtwork:true,emojiService:'twemoji',durationMs:250,exit:'none'});
 try{
  o.receive(fromChatbusSignal(event,1000).signal);
  const quote=root.querySelector('.overlay-event-quote')!;
  expect(quote.querySelectorAll('img')).toHaveLength(2);
  expect(quote.querySelector('img')?.alt).toBe('Wave');
  quote.querySelector('img')!.dispatchEvent(new Event('error'));
  expect(quote.textContent).toContain('Wave');
  o.configure({fontSize:44});expect(root.querySelector('.overlay-event-quote')).toBe(quote);
  vi.advanceTimersByTime(250);o.replayLast();
  expect(root.querySelector('.overlay-event-quote img[alt=Wave]')).not.toBeNull();
  o.configure({inlineArtwork:false});expect(root.querySelector('.overlay-event-quote')?.textContent).toBe(message.text);
 }finally{o.dispose();vi.useRealTimers();}
});
it('validates pin evidence through state, updates same card, suppresses flagged and unsafe URLs and removes on unpin',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const root=document.createElement('div'),w=createPinnedMessageWidget(root,{enabled:true,inlineArtwork:true,emojiService:'twemoji'});
 try{
  const p:RichSocialSignal={...fromChatbusSignal({...event,type:'message-pin',data:{messageId:'m1',text:message.text,username:'fox'}},1000).signal,source:{platform:'twitch',channelName:'garden',origin:'replay'}};
  w.receive(p);const card=root.querySelector('.overlay-pin-card');
  expect(card?.querySelectorAll('img')).toHaveLength(2);
  w.receive({...p,event:{...p.event,occurredAtMs:1001},pinParts:p.pinParts!.map(part=>part.type==='emote'?{...part,art:{...part.art,content:{sexual:true}}}:part)});
  expect(root.querySelector('.overlay-pin-card')).toBe(card);
  expect(card?.querySelector('img[alt=Wave]')).toBeNull();expect(card?.textContent).toContain('[emote hidden]');
  w.receive({...p,event:{...p.event,occurredAtMs:1002},pinParts:p.pinParts!.map(part=>part.type==='emote'?{...part,art:{...part.art,url:'javascript:alert(1)'}}:part)});
  expect(card?.querySelector('img[alt=Wave]')).toBeNull();expect(card?.textContent).toContain('Wave');
  w.receive({...p,event:{...p.event,type:'message-unpin',occurredAtMs:1003},pin:{phase:'remove',messageId:'m1'}});
  expect(root.querySelector('.overlay-pin-card')).toBeNull();
 }finally{w.dispose();vi.useRealTimers();}
});
it('keeps new artwork options independent and off by default',()=>{
 const o=normalizeOptions({eventInlineArtwork:true,eventEmojiService:'twemoji'});
 expect(readOptions(writeOptions(o,'events'),'events')).toMatchObject({eventInlineArtwork:true,eventEmojiService:'twemoji'});
 expect(readOptions(writeOptions(o,'chat'),'chat')).toMatchObject({eventInlineArtwork:false,eventEmojiService:'system'});
});
it('enriches a real relay pin only from a matching recently observed emote message; moderation and expiry revoke evidence',()=>{
 let now=1000;const cache=createPinInlineEvidence(()=>now);
 const pin=fromChatbusSignal({type:'message-pin',platform:'twitch',channelName:'garden',timestamp:1000,data:{messageId:'m1',text:message.text,username:'fox'}},1000).signal;
 cache.observe({...event,type:'message',origin:'live'});
 expect(cache.enrich(pin).pinParts).toHaveLength(3);
 expect(cache.enrich({...pin,source:{...pin.source,channelName:'other'}}).pinParts).toBeUndefined();
 expect(cache.enrich({...pin,pin:{...pin.pin!,username:'other'}}).pinParts).toBeUndefined();
 cache.observe({type:'message-delete',platform:'twitch',channelName:'garden',timestamp:1001,data:{messageId:'m1'}});
 expect(cache.enrich(pin).pinParts).toBeUndefined();
 cache.observe({...event,type:'message',origin:'live'});
 now+=120001;expect(cache.enrich(pin).pinParts).toBeUndefined();
});
it('bounds the pin evidence cache, ignores replay and clears timed-out senders',()=>{
 const cache=createPinInlineEvidence(()=>1000);
 const pin=(id:string)=>fromChatbusSignal({type:'message-pin',platform:'twitch',channelName:'garden',timestamp:1000,data:{messageId:id,text:message.text,username:'fox'}},1000).signal;
 cache.observe({...event,type:'message',origin:'replay'});
 expect(cache.enrich(pin('m1')).pinParts).toBeUndefined();
 for(let i=0;i<65;i++)cache.observe({...event,type:'message',origin:'live',message:{...message,id:'m'+i}});
 expect(cache.enrich(pin('m0')).pinParts).toBeUndefined();
 expect(cache.enrich(pin('m64')).pinParts).toHaveLength(3);
 cache.observe({type:'user-timeout',platform:'twitch',channelName:'garden',timestamp:1000,user:message.user});
 expect(cache.enrich(pin('m64')).pinParts).toBeUndefined();
});
