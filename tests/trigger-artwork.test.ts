import {createConnectedTriggerArtwork} from '../src/trigger-artwork';
import {expect,it,vi} from 'vitest';
import {createTriggerDirector,parseTriggerRules,serializeTriggerRules} from '../src/overlay-triggers';
import {createTriggerPresentation} from '../src/trigger-presentation';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage,EmoteArtwork} from '../src/chatbus';
const art=(id:string,patch:Partial<EmoteArtwork>={}):EmoteArtwork=>({id,code:id,url:'https://example.invalid/'+id+'.png',overlays:[],modifiers:[],animated:false,...patch});
const message=(id:string,arts:EmoteArtwork[]):DisplayMessage=>({id,timestamp:1,sourceId:'twitch:garden',user:{name:'Fox',roles:['moderator'],badges:[]},parts:[{type:'text',text:'!hype '},...arts.map(emote=>({type:'emote' as const,emote}))]});
it('round trips opt-in particles only on confetti and rain',()=>{
 const rules='!hype -> confetti @mods art:emotes 5s\nraid -> rain art:emotes 4s';
 expect(serializeTriggerRules(rules,'wall')).toBe(rules);
 expect(parseTriggerRules('raid -> pulse art:emotes\nraid -> rain art:unknown\nraid -> rain art:emotes art:emotes','chat').rules).toEqual([]);
 expect(readOptions(writeOptions(normalizeOptions({wallTriggerRules:rules}),'wall'),'wall').wallTriggerRules).toBe(rules);
});
it('projects at most four distinct safe base URLs from admitted evidence; no guessing, flagged or hidden art',()=>{
 const d=createTriggerDirector('wall','!hype -> confetti art:emotes cd:1s',{now:()=>1000});
 try{
  expect(d.receiveMessage(message('x',[art('unsafe',{url:'javascript:alert(1)'}),art('credential',{url:'https://user:pass@example.invalid/a'}),art('flagged',{content:{sexual:true}}),art('hidden',{modifiers:[{code:'hidden',flags:1}]}),art('unknown',{animated:undefined}),art('a'),art('a'),art('b'),art('c'),art('d'),art('e')]),'static-only')).toBe(true);
  expect(d.active()?.artwork).toEqual(['a','b','c','d'].map(x=>'https://example.invalid/'+x+'.png'));
  d.cancelArtwork();expect(d.active()).toBeNull();
  expect(d.receiveMessage(message('y',[art('a')]),'static-only')).toBe(false); // cooldown retained
  d.clear();d.receiveMessage(message('z',[art('a')]));expect(d.active()?.artwork).toBeUndefined(); // untrusted bridge
 }finally{d.dispose();}
});
it('keeps existing particle cap, failure fallback, and releases DOM on supersession',()=>{
 const root=document.createElement('main');document.body.append(root);
 const p=createTriggerPresentation(root);
 try{
  p.show({effect:'rain',key:'!hype',label:'Fox',durationMs:5000,artwork:[art('a').url,art('b').url]});
  const imgs=Array.from(document.querySelectorAll<HTMLImageElement>('.overlay-trigger-particle img'));
  expect(imgs).toHaveLength(18);
  expect(new Set(imgs.map(x=>x.src)).size).toBe(2);
  imgs[0]!.dispatchEvent(new Event('load'));expect(imgs[0]!.parentElement?.dataset.artwork).toBe('ready');
  imgs[0]!.dispatchEvent(new Event('error'));expect(imgs[0]!.isConnected).toBe(false);
  p.show({effect:'confetti',key:'!hype',label:'Fox',durationMs:5000,artwork:['javascript:alert(1)']});
  expect(document.querySelectorAll('.overlay-trigger-particle')).toHaveLength(22);
  expect(document.querySelectorAll('.overlay-trigger-particle img')).toHaveLength(0);
  p.show(null);expect(document.querySelectorAll('.overlay-trigger-particle')).toHaveLength(0);
 }finally{p.dispose();root.remove();}
});
it('uses only exact validated social quote evidence, with no image on replay or static-only projected quotes',()=>{
 const d=createTriggerDirector('chat','cheer -> rain art:emotes cd:1s');
 const signal={schemaVersion:1 as const,producer:'chatbus' as const,source:{platform:'twitch' as const,channelName:'garden',origin:'live' as const},event:{id:'c',type:'cheer' as const,occurredAtMs:1000,receivedAtMs:1000},message:{id:'m',text:'Wave'},quoteParts:[{type:'emote' as const,text:'Wave',art:art('wave')}]};
 try{
  expect(d.receiveSignal(signal,'flagged')).toBe(true);expect(d.active()?.artwork).toEqual([art('wave').url]);
  d.clear();expect(d.receiveSignal({...signal,source:{...signal.source,origin:'replay'}},'flagged')).toBe(false);
  expect(d.receiveSignal(signal,'static-only')).toBe(true);expect(d.active()?.artwork).toBeUndefined();
  d.clear();d.receiveSignal({...signal,message:{id:'m',text:'mismatch'}},'flagged');expect(d.active()?.artwork).toBeUndefined();
 }finally{d.dispose();}
});

it('retains only bounded eligible artwork from currently connected rooms, independent of rule configuration',()=>{
 const cache=createConnectedTriggerArtwork();
 cache.observe('twitch:garden',message('offline',[art('offline')]),'off');
 expect(cache.artwork('off')).toEqual([]);
 cache.sync(['twitch:garden','kick:other']);
 cache.observe('twitch:garden',message('one',[art('a'),art('flagged',{content:{sexual:true}}),art('b'),art('motion',{animated:true})]),'off');
 cache.observe('kick:other',message('two',[art('c'),art('d')]),'off');
 cache.observe('twitch:unconnected',message('three',[art('unconnected')]),'off');
 expect(cache.artwork('off').map(a=>a.id)).toEqual(['c','d','a','b']);
 expect(cache.artwork('static-only').map(a=>a.id)).toEqual(['c','d','a','b']);
 cache.sync(['twitch:garden']);
 expect(cache.artwork('off').map(a=>a.id)).toEqual(['a','b','motion']);
 expect(cache.artwork('static-only').map(a=>a.id)).toEqual(['a','b']);
 cache.clear();expect(cache.connected()).toBe(true);expect(cache.artwork('off')).toEqual([]);
 cache.observe('twitch:garden',message('four',[art('fresh')]),'off');
 cache.sync([]);expect(cache.connected()).toBe(false);
 cache.sync(['twitch:garden']);expect(cache.artwork('off')).toEqual([]);
});
