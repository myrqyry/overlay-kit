import {it,expect,vi} from 'vitest';
import {parseTriggerRules,serializeTriggerRules,createTriggerDirector} from '../src/overlay-triggers';
import {normalizeOptions,writeOptions,readOptions} from '../src/options';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import type {DisplayMessage} from '../src/chatbus';
const signal=(id:string,bits?:number,channelName='garden'):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName,origin:'live'},event:{id,type:'cheer',occurredAtMs:1000,receivedAtMs:1000},measurements:{bits}});
const msg=(id:string,roles:string[],text='!hype'):DisplayMessage=>({id,timestamp:1000,sourceId:'twitch:garden',user:{name:'Fox',roles,badges:[]},parts:[{type:'text',text}]});
it('round trips bounded clauses in any order without widening invalid rules',()=>{
 const input='cheer >= 500 -> confetti cd:20s sound:arcade 8s\n!hype -> pulse @vip sound:soft 4s cd:10s';
 const parsed=parseTriggerRules(input,'chat');
 expect(parsed.errors).toEqual([]);
 expect(parsed.rules[0]).toMatchObject({key:'cheer',minCount:500,cooldownMs:20000,sound:'arcade',durationMs:8000});
 expect(parsed.rules[1]).toMatchObject({access:'vip',sound:'soft',cooldownMs:10000});
 expect(parseTriggerRules(serializeTriggerRules(input,'chat'),'chat').rules).toEqual(parsed.rules);
 const settings=normalizeOptions({chatTriggerRules:input});
 expect(readOptions(writeOptions(settings,'chat'),'chat').chatTriggerRules).toBe(serializeTriggerRules(input,'chat'));
 expect(parseTriggerRules('follow >= 2 -> pulse\ncheer >= 0 -> pulse\ncheer >= 1.5 -> pulse\n!hype -> pulse cd:0s\n!hype -> pulse cd:300s cd:5s\nraid -> pulse @vip\nraid -> pulse sound:remote\n!hype >= 5 -> pulse','chat').rules).toEqual([]);
});
it('uses highest qualifying numeric rule before fallback, retains scoped cooldown and missing evidence safety',()=>{
 vi.useFakeTimers();const d=createTriggerDirector('wall','cheer -> pulse 2s\ncheer >= 500 -> confetti cd:20s sound:arcade 8s\ncheer >= 1000 -> rain cd:20s 8s');
 try{
  expect(d.receiveSignal(signal('a',499))).toBe(true);expect(d.active()?.effect).toBe('pulse');
  expect(d.receiveSignal(signal('b',500))).toBe(true);expect(d.active()).toMatchObject({effect:'confetti',sound:'arcade'});
  expect(d.receiveSignal(signal('c',999))).toBe(false);
  expect(d.receiveSignal(signal('d',1000))).toBe(true);expect(d.active()?.effect).toBe('rain');
  expect(d.receiveSignal(signal('e',500,'elsewhere'))).toBe(true);
  vi.advanceTimersByTime(20000);expect(d.receiveSignal(signal('f',500))).toBe(true);
  d.configure('cheer >= 500 -> confetti');
  expect(d.receiveSignal(signal('missing'))).toBe(false);
  expect(d.receiveSignal(signal('fractional',500.5))).toBe(false);
  expect(d.receiveSignal({...signal('wrong',1000),source:{platform:'kick',channelName:'garden',origin:'live'}})).toBe(false);
 }finally{d.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
});
it('role gates require normalized explicit roles, not badge art; staff are allowed',()=>{
 const d=createTriggerDirector('chat','!hype -> pulse @vip 2s\n!sub -> rain @subs 2s');
 try{
  expect(d.receiveMessage(msg('a',[]))).toBe(false);
  expect(d.receiveMessage({...msg('b',[]),user:{name:'Fox',badges:[{id:'vip',name:'VIP'}]}})).toBe(false);
  expect(d.receiveMessage(msg('c',['vip']))).toBe(true);
  expect(d.receiveMessage(msg('d',['vip'],'!sub'))).toBe(false);
  expect(d.receiveMessage(msg('e',['subscriber'],'!sub'))).toBe(true);
  d.clear();expect(d.receiveMessage(msg('f',['moderator']))).toBe(true);
 }finally{d.dispose();}
});
it('distinguishes raid viewers, gift quantities and explicit Kick gifts from money',()=>{
 const d=createTriggerDirector('wall','raid >= 50 -> pulse\ngift-subscription >= 5 -> confetti\ndonation >= 10 -> rain');
 const base=signal('base');
 const raid=(id:string,count?:number):SocialSignalV1=>({...base,event:{...base.event,type:'raid',id},measurements:{count}});
 const gift=(id:string,count?:number):SocialSignalV1=>({...base,event:{...base.event,type:'gift-subscription',id},measurements:{count}});
 const donation=(id:string,amount?:number):SocialSignalV1=>({...base,source:{...base.source,platform:'kick'},event:{...base.event,type:'donation',id},measurements:{amount:'100.00',currency:'USD'},...(amount===undefined?{}:{kickGift:{amount}})});
 try{
  expect(d.receiveSignal(raid('r1',49))).toBe(false);expect(d.receiveSignal(raid('r2',50))).toBe(true);
  expect(d.receiveSignal(gift('g1'))).toBe(false);expect(d.receiveSignal(gift('g2',5))).toBe(true);
  expect(d.receiveSignal(donation('d1'))).toBe(false);expect(d.receiveSignal(donation('d2',9))).toBe(false);expect(d.receiveSignal(donation('d3',10))).toBe(true);
  expect(d.receiveSignal({...donation('d4',10),source:{...base.source,platform:'twitch'}})).toBe(false);
 }finally{d.dispose();}
});

it('accepts the expanded bounded syntax and preserves old canonical spellings',()=>{
 const input='!dance -> rain @sub cd:600s chime:fanfare 5s';
 expect(serializeTriggerRules(input,'chat')).toBe('!dance -> rain @subs cd:600s sound:fanfare 5s');
 expect(parseTriggerRules('raid -> pulse cd:1s','wall').rules[0]?.cooldownMs).toBe(1000);
 expect(parseTriggerRules(Array.from({length:24},(_,i)=>'!cmd'+i+' -> pulse').join('\n'),'chat').rules).toHaveLength(24);
 expect(parseTriggerRules('raid -> pulse cd:601s','wall').errors[0]).toContain('1–600');
 expect(parseTriggerRules('# comment\nraid -> pulse chime:laser\nraid -> pulse sound:bell chime:arcade','wall').errors).toEqual(['Line 2: unknown chime "laser"','Line 3: repeated sound clause']);
});

it('rejects a draft that would exceed the saved character budget after canonical expansion',()=>{
 const input=Array.from({length:24},(_,i)=>'reward-redemption:'+String(i).padStart(2,'0')+'x'.repeat(73)+'->pulse').join('\n');
 expect(input.length).toBeLessThanOrEqual(2500);
 expect(parseTriggerRules(input,'wall').errors).toContain('Saved rules exceed 2500 characters');
 expect(serializeTriggerRules(input,'wall')).toBe('');
});
