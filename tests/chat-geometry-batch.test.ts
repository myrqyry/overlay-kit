import {afterEach,expect,it,vi} from 'vitest';
import {createChatFeed} from '../src/views';
import type {DisplayMessage} from '../src/chatbus';

const message=(id:string):DisplayMessage=>({id,timestamp:1,user:{name:'Ada',badges:[]},parts:[{type:'text',text:id}]});
function fixture(){
 const frames=new Map<number,FrameRequestCallback>();let next=0;
 vi.stubGlobal('requestAnimationFrame',(fn:FrameRequestCallback)=>{frames.set(++next,fn);return next;});
 vi.stubGlobal('cancelAnimationFrame',(id:number)=>frames.delete(id));
 const root=document.createElement('div');document.body.append(root);
 const feed=createChatFeed(root,{nameplateStyle:'floating',messageOutline:3.5,deleteEffect:'none',enter:'none',maxActive:10});
 const style=globalThis.getComputedStyle;
 const reads:string[]=[];
 vi.spyOn(globalThis,'getComputedStyle').mockImplementation((element,pseudo)=>{
  const result=style(element,pseudo);
  if(element instanceof HTMLElement&&element.dataset.messageId){
   reads.push(element.dataset.messageId);
   return new Proxy(result,{get(target,key){if(key==='borderTopWidth'||key==='borderRightWidth'||key==='borderBottomWidth'||key==='borderLeftWidth')return '3px';return Reflect.get(target,key);}});
  }
  return result;
 });
 return {root,feed,frames,reads,step(){const work=[...frames.values()];frames.clear();work.forEach(fn=>fn(16));},dispose(){feed.dispose();root.remove();}};
}
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
it('coalesces mounted geometry into one frame, drops moderated rows, and applies current paint',()=>{
 const f=fixture();
 try{
  f.feed.receive(message('a'));f.feed.receive(message('b'));f.feed.receive(message('removed'));
  f.feed.removeMessage('removed');
  f.feed.configure({messageOutline:4.5});f.feed.refreshAppearance();
  expect(f.reads).toEqual([]);
  expect(f.frames.size).toBe(1);
  f.step();
  expect(f.reads).toEqual(['a','b']);
  for(const ring of Array.from(f.root.querySelectorAll<HTMLElement>('[data-message-paint-outline]'))){
   expect(ring.style.inset).toBe('-3px');expect(ring.style.borderWidth).toBe('3px');
  }
  expect(f.root.querySelector('[data-message-id=removed]')).toBeNull();
 }finally{f.dispose();}
});
it('cancels pending geometry on clear and disposal, and does not schedule for plain rows',()=>{
 const f=fixture();
 try{
  f.feed.receive(message('a'));expect(f.frames.size).toBe(1);
  f.feed.clear();expect(f.frames.size).toBe(0);
  f.feed.configure({messageOutline:0,nameplateStyle:'inline'});f.feed.receive(message('plain'));
  expect(f.frames.size).toBe(0);
  f.feed.configure({messageOutline:3,nameplateStyle:'floating'});f.feed.refreshAppearance();
  expect(f.frames.size).toBe(1);
  f.feed.dispose();expect(f.frames.size).toBe(0);
 }finally{f.dispose();}
});
