import {it,expect,vi} from 'vitest';
import {parseTriggerRules,serializeTriggerRules,createTriggerDirector} from '../src/overlay-triggers';
import {projectTriggerAppearance} from '../src/trigger-appearance';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {SocialSignalV1} from '@myrqyry/chatbus';
const signal=(id:string,type:'raid'|'follow'='raid'):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'live'},event:{type,id,occurredAtMs:1,receivedAtMs:1}});
it('accepts only explicit built-in chat style selectors and known case-sensitive palette IDs',()=>{
 const rules='raid -> style:paper 5s\n!retro -> style:phosphor @vip cd:10s sound:arcade 4s\nfollow -> palette:Synthwave84 10s';
 const p=parseTriggerRules(rules,'chat');
 expect(p.errors).toEqual([]);
 expect(p.rules[0]).toMatchObject({effect:'morph',chatStyle:'paper'});
 expect(p.rules[2]).toMatchObject({effect:'morph',palette:'Synthwave84'});
 expect(serializeTriggerRules(rules,'chat')).toBe(rules);
 expect(parseTriggerRules(rules,'wall').rules).toHaveLength(1);
 expect(parseTriggerRules('raid -> palette:synthwave84 5s\nraid -> palette:unknown\nraid -> style:custom\nraid -> paper\nraid -> morph\nraid -> palette:https://bad','chat').rules).toEqual([]);
 expect(parseTriggerRules('raid -> palette:original','wall').rules[0]).toMatchObject({palette:'original'});
 const opts=normalizeOptions({chatTriggerRules:rules});
 expect(readOptions(writeOptions(opts,'chat'),'chat').chatTriggerRules).toBe(rules);
});
it('projects cues onto the latest base without mutating persisted settings, respecting crisp capture',()=>{
 const initial=normalizeOptions({chatStyle:'plain',chatPalette:'EarthBound',wallStyle:'original',motion:'float'});
 const paper=parseTriggerRules('raid -> style:paper','chat').rules[0]!;
 const palette=parseTriggerRules('raid -> palette:Synthwave84','chat').rules[0]!;
 expect(projectTriggerAppearance(initial,'chat',paper)).toMatchObject({chatStyle:'paper',chatPalette:'EarthBound'});
 expect(projectTriggerAppearance(initial,'chat',palette)).toMatchObject({chatStyle:'plain',chatPalette:'Synthwave84'});
 const updated={...initial,chatStyle:'phosphor' as const,chatPalette:'CatppuccinLatte-Green'};
 expect(projectTriggerAppearance(updated,'chat',paper).chatStyle).toBe('paper');
 expect(projectTriggerAppearance(updated,'chat',null)).toBe(updated);
 expect(projectTriggerAppearance({...initial,chatCrispKey:true},'chat',paper).chatStyle).toBe('plain');
 expect(projectTriggerAppearance(initial,'wall',paper)).toBe(initial);
 expect(projectTriggerAppearance(initial,'wall',parseTriggerRules('raid -> holo-foil','wall').rules[0]!).wallStyle).toBe('holo-foil');
 expect(initial.chatStyle).toBe('plain');
});
it('retains morph metadata during director lifecycle and restores on clear/expiry/supersession',()=>{
 vi.useFakeTimers();
 const saved=normalizeOptions({chatStyle:'plain',chatPalette:'EarthBound'}),changes:string[]=[];
 let base=saved;
 const d=createTriggerDirector('chat','raid -> style:paper 2s\nfollow -> palette:Synthwave84 2s',{onChange:cue=>{const effective=projectTriggerAppearance(base,'chat',cue);changes.push(effective.chatStyle+':'+effective.chatPalette);}});
 try{
  expect(d.receiveSignal(signal('a'))).toBe(true);expect(changes.at(-1)).toBe('paper:EarthBound');
  base={...saved,chatStyle:'phosphor',chatPalette:'original'};
  expect(projectTriggerAppearance(base,'chat',d.active()).chatStyle).toBe('paper');
  expect(d.receiveSignal(signal('b','follow'))).toBe(true);expect(changes.at(-1)).toBe('phosphor:Synthwave84');
  vi.advanceTimersByTime(2000);expect(changes.at(-1)).toBe('phosphor:original');
  d.clear();expect(d.active()).toBeNull();
 }finally{d.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
});
