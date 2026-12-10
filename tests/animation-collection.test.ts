import {afterEach,expect,it,vi} from 'vitest';
import {DEFAULT_OPTIONS,normalizeOptions,writeOptions,readOptions,optionsForEditor} from '../src/options';
import {createChatFeed,createEmoteWall} from '../src/views';
import {eventEntranceName,eventExitName,widgetArrival,widgetCompletion} from '../src/event-appearance';
import {parseEventOverrides} from '../src/event-overrides';
import type {DisplayMessage} from '../src/chatbus';
const enter=['iris-open','diagonal-reveal','rubber-stamp'] as const;
const exit=['iris-close','diagonal-wipe','rubber-peel'] as const;
const paths=['figure-eight','pendulum','zigzag'] as const;
const message:DisplayMessage={id:'hello',timestamp:1000,user:{name:'Viewer',badges:[]},parts:[{type:'text',text:'Hello!'},{type:'emote',emote:{id:'x',code:'X',url:'/assets/smile.svg',overlays:[],modifiers:[]}}]};
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
it('exposes the new choices in all owning inspectors and round trips source URLs',()=>{
 for(const [view,key,values] of [
  ['chat','enter',enter],['chat','exit',exit],['wall','wallEnter',enter],['wall','wallExit',exit],
  ['events','eventMotion',enter],['events','eventExit',exit],['events','eventWidgetMotion',enter],['events','eventWidgetExit',exit],
  ['wall','motion',paths],['chat','letterEnter',['domino','elastic']],['chat','letterExit',['domino','elastic']]
 ] as const){
  const choices=optionsForEditor(view,false).find(o=>o.key===key)?.choices;
  for(const value of values){
   expect(choices?.some(c=>c.value===value),key+':'+value).toBe(true);
   const settings=normalizeOptions({...DEFAULT_OPTIONS,[key]:value});
   expect(readOptions(writeOptions(settings,view),view)[key]).toBe(value);
  }
 }
 expect(parseEventOverrides(JSON.stringify([{kind:'raid',settings:{motion:'iris-open',exit:'iris-close'}}]))).toEqual([{kind:'raid',settings:{motion:'iris-open',exit:'iris-close'}}]);
});
it('keeps full-card motion, letter motion and wall paths independent and cleans up expiry',()=>{
 vi.useFakeTimers();
 for(let i=0;i<enter.length;i++){
  const a=document.createElement('div'),b=document.createElement('div');
  const chat=createChatFeed(a,{enter:enter[i],exit:exit[i],ttlMs:100,letterEnter:'domino',letterExit:'none'});
  const wall=createEmoteWall(b,{wallEnter:enter[i],wallExit:exit[i],motion:paths[i],ttlMs:100});
  try{
   chat.receive(message);wall.receive(message);
   const row=a.querySelector<HTMLElement>('.overlay-chat-message')!,item=b.querySelector<HTMLElement>('[data-wall-item]')!,visual=item.querySelector<HTMLElement>('.overlay-wall-visual')!;
   expect(row.dataset.enter).toBe(enter[i]);expect(row.dataset.letterEnter).toBe('domino');expect(item.dataset.motion).toBe(paths[i]);expect(visual.dataset.wallEnter).toBe(enter[i]);
   vi.advanceTimersByTime(100);
   for(const [element,name] of [[row,'chat-out-'+exit[i]],[visual,'wall-out-'+exit[i]]] as const){
    const completed=new Event('animationend',{bubbles:true});Object.defineProperty(completed,'animationName',{value:name});element.dispatchEvent(completed);
   }
   expect(a.childElementCount).toBe(0);expect(b.childElementCount).toBe(0);
  }finally{chat.dispose();wall.dispose();}
 }
 expect(vi.getTimerCount()).toBe(0);
});
it('reuses the real card keyframes for alerts and widgets',()=>{
 for(let i=0;i<enter.length;i++){
  const card=document.createElement('div');
  expect(eventEntranceName(enter[i])).toBe('chat-in-'+enter[i]);expect(eventExitName(exit[i])).toBe('chat-out-'+exit[i]);
  widgetArrival(card,{motion:enter[i],motionMs:450});expect(card.style.getPropertyValue('--widget-animation')).toBe('chat-in-'+enter[i]);
  widgetCompletion(card,{exit:exit[i],exitMs:500});expect(card.style.getPropertyValue('--widget-animation')).toBe('chat-out-'+exit[i]);
 }
});
