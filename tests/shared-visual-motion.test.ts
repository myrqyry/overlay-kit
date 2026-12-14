import {expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {optionsForEditor,normalizeOptions,readOptions,writeOptions} from '../src/options';
import {eventEntranceName,eventExitName} from '../src/event-appearance';
import {startChatExit} from '../src/chat-motion';
import {startWallExit} from '../src/wall-motion';
import {sharedEntranceName,sharedExitName,SHARED_VISUAL_ENTRANCES,SHARED_VISUAL_EXITS} from '../src/shared-visual-motion';

it('makes compatible visual transitions available in Chat, Wall, Events and widgets',()=>{
 for(const [view,key,values] of [
  ['chat','enter',SHARED_VISUAL_ENTRANCES],['chat','exit',SHARED_VISUAL_EXITS],
  ['wall','wallEnter',SHARED_VISUAL_ENTRANCES],['wall','wallExit',SHARED_VISUAL_EXITS],
  ['events','eventMotion',SHARED_VISUAL_ENTRANCES],['events','eventExit',SHARED_VISUAL_EXITS],
  ['events','eventWidgetMotion',SHARED_VISUAL_ENTRANCES],['events','eventWidgetExit',SHARED_VISUAL_EXITS],
 ] as const)for(const value of values){
  expect(optionsForEditor(view,false).find(o=>o.key===key)?.choices?.some(c=>c.value===value),key+':'+value).toBe(true);
  expect(readOptions(writeOptions(normalizeOptions({[key]:value}),view),view)[key]).toBe(value);
 }
});
it('uses a single definition and same resolved keyframe per shared transition',()=>{
 const shared=readFileSync('src/shared-visual-motion.css','utf8');
 const chat=readFileSync('src/chat-motion.css','utf8'),wall=readFileSync('src/wall-motion.css','utf8');
 for(const [effects,resolve,eventResolve] of [[SHARED_VISUAL_ENTRANCES,sharedEntranceName,eventEntranceName],[SHARED_VISUAL_EXITS,sharedExitName,eventExitName]] as const){
  for(const effect of effects){
   const name=resolve(effect)!;expect(eventResolve(effect as never)).toBe(name);
   expect(shared.split('@keyframes '+name+' ').length).toBe(2);
   expect(chat).not.toContain('@keyframes '+name+' ');expect(wall).not.toContain('@keyframes '+name+' ');
   expect(chat).toContain(name);expect(wall).toContain(name);
  }
 }
 for(const css of [chat,wall])expect(css).toContain('@import "./shared-visual-motion.css";');
});
it('finishes both lifecycles on the same keyframe, not an unrelated animation',()=>{
 vi.useFakeTimers();
 try{
  for(const effect of SHARED_VISUAL_EXITS){
   const a=document.createElement('div'),b=document.createElement('div'),doneA=vi.fn(),doneB=vi.fn();
   startChatExit(a,effect,400,doneA);startWallExit(b,effect,400,doneB);
   for(const element of [a,b]){
    const wrong=new Event('animationend');Object.defineProperty(wrong,'animationName',{value:'unrelated'});element.dispatchEvent(wrong);
   }
   expect(doneA).not.toHaveBeenCalled();expect(doneB).not.toHaveBeenCalled();
   for(const element of [a,b]){
    const right=new Event('animationend');Object.defineProperty(right,'animationName',{value:sharedExitName(effect)});element.dispatchEvent(right);
   }
   expect(doneA).toHaveBeenCalledTimes(1);expect(doneB).toHaveBeenCalledTimes(1);
  }
  expect(vi.getTimerCount()).toBe(0);
 }finally{vi.useRealTimers();}
});
