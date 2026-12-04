import {expect,it} from 'vitest';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {createAvatarWorld} from '../src/avatar-world';
import {createAvatarCelebrationGate} from '../src/avatar-celebrations';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
const signal=(type:SocialSignalV1['event']['type'],id='one',origin:SocialSignalV1['source']['origin']='live'):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin},event:{type,id,occurredAtMs:1000,receivedAtMs:1000}});
it('accepts only new supported evidence, bounds bursts and rejects replay/test unless explicitly allowed',()=>{
 let now=0;const gate=createAvatarCelebrationGate(()=>now);
 expect(gate.accept(signal('raid'))).toBe('raid');
 now=3000;expect(gate.accept(signal('raid'))).toBeNull();
 expect(gate.accept(signal('cheer','b','replay'))).toBeNull();
 expect(gate.accept(signal('cheer','b','test'))).toBeNull();
 expect(gate.accept(signal('subscription-received','x'))).toBeNull();
 expect(gate.accept(signal('cheer','b'))).toBe('cheer');
 expect(gate.accept(signal('subscription','c'))).toBeNull();
 now=6000;expect(gate.accept(signal('subscription','c'))).toBeNull();
 expect(gate.accept(signal('gift-subscription','d'))).toBe('subscription');
 now=9000;expect(gate.accept(signal('raid','preview','test'),true)).toBe('raid');
});
it('uses train identity and phase, ignores progress and rejects a late begin after completion',()=>{
 let now=0;const gate=createAvatarCelebrationGate(()=>now);
 const train=(id:string,phase:'begin'|'progress'|'end'):SocialSignalV1=>({...signal('hype-train',id),hypeTrain:{id:'train',phase,level:1,total:100}});
 expect(gate.accept(train('a','begin'))).toBe('hype-train');
 now=4000;expect(gate.accept(train('b','begin'))).toBeNull();
 expect(gate.accept(train('c','progress'))).toBeNull();
 expect(gate.accept(train('d','end'))).toBe('hype-train');
 now=8000;expect(gate.accept(train('e','begin'))).toBeNull();
 expect(gate.accept(train('f','end'))).toBeNull();
});
it('launches existing actors together, preserves explicit commands, does not recruit arrivals or restart on chat',()=>{
 const w=createAvatarWorld({commands:true});
 const msg=(id:string,user:string,text='hi')=>({id,timestamp:1,user:{id:user,name:user,badges:[]},parts:[{type:'text' as const,text}]});
 try{
  w.receive(msg('1','a'));w.receive(msg('2','b'));w.receive(msg('3','c','!sleep'));
  expect(w.celebrateSocial('raid')).toBe(true);
  w.step(50);
  const [a,b,c]=w.snapshot();
  expect(a?.hop).toBe(b?.hop);expect(a?.hop).toBeGreaterThan(0);
  expect(a?.celebration?.kind).toBe('raid');expect(c?.command).toBe('sleep');expect(c?.celebration).toBeNull();
  w.receive(msg('4','a'));w.receive(msg('5','d'));expect(w.snapshot().find(a=>a.name==='a')?.celebration?.kind).toBe('raid');
  expect(w.snapshot().find(a=>a.name==='d')?.celebration).toBeNull();
  expect(w.celebrateSocial('cheer')).toBe(false);
  for(let i=0;i<45;i++)w.step(50);
  expect(w.snapshot().every(a=>a.celebration===null)).toBe(true);
  expect(w.celebrateSocial('cheer')).toBe(true);w.cancelCelebration();
  expect(w.snapshot().every(a=>a.celebration===null)).toBe(true);
 }finally{w.dispose();}
});
it('keeps celebration source option independent and off by default',()=>{
 expect(normalizeOptions({}).avatarSocialCelebrations).toBe(false);
 const o=normalizeOptions({avatarSocialCelebrations:true});
 expect(readOptions(writeOptions(o,'avatars'),'avatars').avatarSocialCelebrations).toBe(true);
 expect(readOptions(writeOptions(o,'chat'),'chat').avatarSocialCelebrations).toBe(false);
});
