import {describe,it,expect,vi} from 'vitest';
import {createChatFeed} from '../src/views';
import {createChatMessageElement} from '../src/renderers';
import {formatChatTimestamp} from '../src/chat-time';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage} from '../src/chatbus';
const art={type:'emote' as const,emote:{id:'k',code:'Kappa',url:'/k.png',overlays:[],modifiers:[]}};
const msg:DisplayMessage={id:'one',timestamp:new Date(2026,10,27,17,4,9).getTime(),channelName:'<img src=x>',platform:'twitch',user:{name:'Viewer',badges:[]},parts:[art,{type:'text',text:' '},art]};
describe('chat presentation additions',()=>{
 it('formats local clock times and bounded relative ages without invalid labels',()=>{
  expect(formatChatTimestamp(msg.timestamp,'24h')).toBe('17:04');
  expect(formatChatTimestamp(msg.timestamp,'12h')).toBe('5:04 PM');
  expect(formatChatTimestamp(msg.timestamp,'seconds')).toBe('17:04:09');
  expect(formatChatTimestamp(msg.timestamp,'locale')).toBe(new Date(msg.timestamp).toLocaleTimeString());
  expect(formatChatTimestamp(msg.timestamp,'relative',msg.timestamp+61000)).toBe('1m ago');
  expect(formatChatTimestamp(msg.timestamp,'relative',msg.timestamp-1000)).toBe('now');
  expect(formatChatTimestamp(NaN,'24h')).toBe('');
 });
 it('enlarges only one to three ordinary provider emotes, not text, unicode or paid cheers',()=>{
  const size=(parts:DisplayMessage['parts'])=>createChatMessageElement({...msg,parts},{emoteSize:40,jumboEmotes:'2x'}).querySelector<HTMLElement>('.overlay-emote')!.style.height;
  expect(size(msg.parts)).toBe('80px');
  expect(size([art,art,art,art])).toBe('40px');
  expect(size([art,{type:'text',text:'hi'}])).toBe('40px');
  expect(size([{...art,bits:100}])).toBe('40px');
  expect(size([art,{type:'text',text:'😀'}])).toBe('40px');
 });
 it('hot updates channel labels, timestamps and artwork without replacing body or artwork',()=>{
  const root=document.createElement('div'),feed=createChatFeed(root,{showNames:false,showBadges:false,showPlatformBadges:false,emoteSize:40});
  try{
   feed.receive(msg);const row=root.querySelector<HTMLElement>('.overlay-chat-message')!;
   const content=row.querySelector('.overlay-message-content'),artwork=row.querySelector<HTMLElement>('.overlay-emote')!;
   expect(row.dataset.nameplateEmpty).toBe('true');
   feed.configure({showChannel:true,showTimestamp:true,timestampFormat:'24h',jumboEmotes:'1.5x'});feed.refreshAppearance();
   expect(row.querySelector('.overlay-message-content')).toBe(content);
   expect(row.querySelector('.overlay-emote')).toBe(artwork);
   expect(artwork.style.height).toBe('60px');
   expect(row.querySelector('.overlay-channel-label')?.textContent).toBe('<img src=x>');
   expect(row.querySelector('.overlay-channel-label img')).toBeNull();
   expect(row.dataset.nameplateEmpty).toBe('false');
   expect(row.querySelector('time')?.textContent).toBe('17:04');
   feed.configure({showChannel:false,showTimestamp:false,jumboEmotes:'off'});feed.refreshAppearance();
   expect(row.dataset.nameplateEmpty).toBe('true');expect(row.querySelector('time')).toBeNull();expect(artwork.style.height).toBe('40px');
  }finally{feed.dispose();}
 });
 it('updates relative time using one active clock and releases it on disable, clear and dispose',()=>{
  vi.useFakeTimers();vi.setSystemTime(msg.timestamp);
  const root=document.createElement('div'),feed=createChatFeed(root,{showTimestamp:true,timestampFormat:'relative',ttlMs:60000,exit:'none'});
  try{
   feed.receive(msg);feed.receive({...msg,id:'two'});
   // One scene expiry deadline plus one shared relative timestamp clock.
   expect(vi.getTimerCount()).toBe(2);
   vi.advanceTimersByTime(3000);
   expect(root.querySelector('time')?.textContent).toBe('3s ago');
   feed.configure({showTimestamp:false});feed.refreshAppearance();expect(vi.getTimerCount()).toBe(1);
   feed.configure({showTimestamp:true});feed.refreshAppearance();expect(vi.getTimerCount()).toBe(2);
   feed.clear();expect(vi.getTimerCount()).toBe(0);
   feed.receive(msg);expect(vi.getTimerCount()).toBe(2);
  }finally{feed.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
 });
 it('round trips new options and preserves old defaults',()=>{
  expect(readOptions('?'+writeOptions(normalizeOptions({showChannel:true,timestampFormat:'relative',jumboEmotes:'2x'}),'chat'),'chat')).toMatchObject({showChannel:true,timestampFormat:'relative',jumboEmotes:'2x'});
  expect(normalizeOptions({})).toMatchObject({showChannel:false,timestampFormat:'locale',jumboEmotes:'off'});
 });
});
