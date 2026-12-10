import {expect,it,vi} from 'vitest';
import {createTriggerDirector} from '../src/overlay-triggers';
import type {DisplayMessage} from '../src/chatbus';
import type {SocialSignalV1} from '@myrqyry/chatbus';
const msg=(id:string,text:string,roles:string[]=[]):DisplayMessage=>({id,timestamp:1,platform:'twitch',channelName:'garden',sourceId:'twitch:garden',user:{name:'Fox',roles,badges:[]},parts:[{type:'text',text}]});
const signal=(id:string,type:SocialSignalV1['event']['type']='raid'):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'live'},event:{type,id,occurredAtMs:1,receivedAtMs:1}});
it('protects a celebration until its original deadline without consuming blocked-rule cooldown',()=>{
 vi.useFakeTimers();
 const changes:unknown[]=[];
 const d=createTriggerDirector('wall','raid -> palette:Synthwave84 4s\n!any -> rain @any cd:20s sound:arcade 6s\n!mod -> confetti @mods 2s',{onChange:c=>changes.push(c)});
 try{
  expect(d.receiveSignal(signal('raid'))).toBe(true);
  const before=d.active();expect(before).toMatchObject({priority:3,palette:'Synthwave84'});
  vi.advanceTimersByTime(1000);
  expect(d.receiveMessage(msg('a','!any'))).toBe(false);
  expect(d.receiveMessage(msg('m','!mod',['moderator']))).toBe(false);
  expect(d.active()).toEqual(before);expect(changes).toHaveLength(1);
  vi.advanceTimersByTime(3000);expect(d.active()).toBeNull();
  expect(d.receiveMessage(msg('a','!any'))).toBe(false); // rejected input still deduplicated
  expect(d.receiveMessage(msg('b','!any'))).toBe(true); // no cooldown consumed
  expect(d.receiveMessage(msg('staff','!mod',['moderator']))).toBe(true);
  expect(d.active()?.priority).toBe(2);
  expect(d.receiveSignal(signal('sub','subscription'))).toBe(false); // no configured rule
 }finally{d.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
});
it('retains latest-wins for equal priority, and uses the rule gate rather than cosmetic or sender status',()=>{
 vi.useFakeTimers();
 const d=createTriggerDirector('chat','!any -> rain @any 4s\n!vip -> pulse @vip 4s\n!mod -> confetti @mods 4s\nraid -> spotlight 4s\nsubscription -> pulse 4s');
 try{
  expect(d.receiveMessage(msg('a','!any',['moderator']))).toBe(true);expect(d.active()?.priority).toBe(1);
  expect(d.receiveMessage(msg('b','!vip',['vip']))).toBe(true);expect(d.active()?.priority).toBe(1);
  expect(d.receiveMessage(msg('c','!mod',['moderator']))).toBe(true);
  expect(d.receiveMessage(msg('d','!any'))).toBe(false);
  expect(d.receiveSignal(signal('r'))).toBe(true);
  expect(d.receiveSignal(signal('s','subscription'))).toBe(true);expect(d.active()?.key).toBe('subscription');
  d.clear();expect(d.receiveMessage(msg('e','!any'))).toBe(true);
 }finally{d.dispose();vi.useRealTimers();}
});
