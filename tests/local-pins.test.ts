import {it,expect,vi} from 'vitest';
import {createPinnedMessageWidget} from '../src/pinned-message';
import {createPinnedState} from '../src/pinned-state';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage} from '../src/chatbus';
import type {RichSocialSignal} from '../src/event-inline-evidence';
const msg=(id:string,text:string,roles:string[]=['moderator'],platform='twitch',channel='garden'):DisplayMessage=>({id,timestamp:1000,platform,channelName:channel,sourceId:platform+':'+channel,user:{id:'mod-1',username:'fox',name:'Fox',roles,badges:[]},parts:[{type:'text',text}]});
const event=(message:DisplayMessage)=>({type:'message' as const,message});
const native=(phase:'set'|'remove',time=1000):RichSocialSignal=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'replay'},event:{type:phase==='set'?'message-pin':'message-unpin',occurredAtMs:time,receivedAtMs:time},pin:phase==='set'?{phase,messageId:'native',text:'Provider pin',username:'viewer'}:{phase,messageId:'native'}});
it('requires explicit opt-in and exact staff roles, rejects replay, malformed commands and unknown sources',()=>{
 const root=document.createElement('div'),w=createPinnedMessageWidget(root,{enabled:true});
 try{
  expect(w.observeLocal(event(msg('1','!pin no')))).toBe(false);
  w.configure({localCommands:true});
  expect(w.observeLocal(event(msg('2','!pin no',[])))).toBe(false);
  expect(w.observeLocal(event({...msg('3','!pin no',[]),user:{name:'Fake',username:'fake',badges:[{id:'moderator',name:'Moderator'}]}}))).toBe(false);
  expect(w.observeLocal({...event(msg('4','!pin no')),replay:true})).toBe(false);
  expect(w.observeLocal(event(msg('5','!pinning no')))).toBe(false);
  expect(w.observeLocal(event(msg('6','!pin   ')))).toBe(false);
  expect(w.observeLocal(event(msg('7','!pin '+ 'x'.repeat(501))))).toBe(false);
  expect(w.observeLocal(event(msg('8','!pin no',['mod'],'unknown')))).toBe(false);
  expect(w.observeLocal(event(msg('9','!pin <b>Literal</b>')))).toBe(true);
  expect(root.querySelector('.overlay-pin-text')?.textContent).toBe('<b>Literal</b>');
  expect(root.querySelector('.overlay-pin-card')?.textContent).toContain('Local pin');
  expect(root.querySelector('b')).toBeNull();
  expect(w.observeLocal(event(msg('9','!pin <b>Literal</b>')))).toBe(false);
  w.configure({localCommands:false});expect(root.querySelector('.overlay-pin-card')).toBeNull();
 }finally{w.dispose();}
});
it('keeps native authority, no resurrection after native removal, local unpin never affects native',()=>{
 let now=1000;const state=createPinnedState(()=>now);
 expect(state.receiveLocal(event(msg('a','!pin local')))).toBe(true);
 expect(state.localSnapshot()).toHaveLength(1);
 expect(state.receive(native('set'))).toBe(true);expect(state.localSnapshot()).toHaveLength(0);
 expect(state.receiveLocal(event(msg('b','!pin hidden')))).toBe(false);
 expect(state.receiveLocal(event(msg('c','!unpin')))).toBe(false);
 expect(state.snapshot()).toHaveLength(1);
 now=2000;state.receive(native('remove',now));expect(state.snapshot()).toHaveLength(0);expect(state.localSnapshot()).toHaveLength(0);
 expect(state.receiveLocal(event(msg('d','!pin new')))).toBe(true);
 expect(state.receiveLocal(event(msg('e','!unpin')))).toBe(true);
 expect(state.localSnapshot()).toHaveLength(0);
});
it('expires, moderates and scopes local pins independently, including case-sensitive YouTube video IDs',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const root=document.createElement('div'),w=createPinnedMessageWidget(root,{enabled:true,localCommands:true});
 try{
  w.observeLocal(event(msg('a','!pin twitch')));
  w.observeLocal(event(msg('b','!pin youtube',['owner'],'youtube','AbCdEfGhI12')));
  w.observeLocal(event(msg('c','!pin tiktok',['mod'],'tiktok','garden')));
  expect(root.querySelectorAll('.overlay-pin-card')).toHaveLength(3);
  w.observeLocal({type:'user-clear',sourceId:'twitch:garden',userId:'mod-1'});
  expect(root.querySelectorAll('.overlay-pin-card')).toHaveLength(2);
  w.observeLocal({type:'delete',messageId:'b'});
  expect(root.querySelectorAll('.overlay-pin-card')).toHaveLength(1);
  w.retainSources(new Set(['tiktok:garden']));expect(root.querySelectorAll('.overlay-pin-card')).toHaveLength(1);
  vi.advanceTimersByTime(300001);expect(root.querySelectorAll('.overlay-pin-card')).toHaveLength(0);
  expect(w.observeLocal(event(msg('c','!pin repeated',['mod'],'tiktok','garden')))).toBe(false);
 }finally{w.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
});
it('round trips the default-off setting only on Events',()=>{
 expect(normalizeOptions({}).eventLocalPins).toBe(false);
 const o=normalizeOptions({eventLocalPins:true});
 expect(readOptions(writeOptions(o,'events'),'events').eventLocalPins).toBe(true);
 expect(writeOptions(o,'chat')).not.toContain('localPins');
});
