import {describe,it,expect,vi} from 'vitest';
import {createChatFeed} from '../src/views';
import {createChatEdgeMask} from '../src/chat-edge-fade';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage} from '../src/chatbus';

const message=(id:string):DisplayMessage=>({id,timestamp:1,user:{name:id,badges:[]},parts:[{type:'text',text:id}]});
describe('danmaku chat',()=>{
 it('roundtrips motion speed and uses the departing left edge',()=>{
   const opts=normalizeOptions({chatLayout:'danmaku',danmakuSpeed:1.5});
   const query=writeOptions(opts,'chat');
   expect(readOptions('?'+query,'chat').danmakuSpeed).toBe(1.5);
   expect(query).toContain('layout=danmaku');
   expect(writeOptions(opts,'wall')).not.toContain('danmakuSpeed');
   expect(createChatEdgeMask({layout:'danmaku',edgeFade:10}).edge).toBe('left');
 });
 it('queues rows, shares velocity, retires through the scene, and preserves rows on layout change',()=>{
   const win=window,frames=new Map<number,FrameRequestCallback>();let serial=0;
   const raf=vi.spyOn(win,'requestAnimationFrame').mockImplementation(cb=>{frames.set(++serial,cb);return serial;});
   const caf=vi.spyOn(win,'cancelAnimationFrame').mockImplementation(id=>{frames.delete(id);});
   const root=document.createElement('div');document.body.append(root);
   Object.defineProperties(root,{clientWidth:{value:300},clientHeight:{value:90}});
   const dispose=vi.fn();
   const feed=createChatFeed(root,{layout:'danmaku',padding:0,spacing:10,ttlMs:120000,maxActive:4,
     renderMessage:m=>{const element=document.createElement('div');element.className='overlay-chat-message';element.dataset.messageId=m.id;
       Object.defineProperties(element,{offsetWidth:{value:100},offsetHeight:{value:60}});return {element,dispose};}});
   const tick=(time:number)=>{const batch=[...frames.values()];frames.clear();batch.forEach(cb=>cb(time));};
   const row=(id:string)=>root.querySelector<HTMLElement>('[data-message-id="'+id+'"]')!;
   try{
     feed.receive(message('a'));feed.receive(message('b'));tick(0);
     expect(row('a').dataset.danmakuState).toBe('flying');
     expect(row('b').dataset.danmakuState).toBe('waiting');
     tick(2000);expect(row('b').dataset.danmakuState).toBe('flying');
     expect(Number.parseFloat(row('a').style.getPropertyValue('--danmaku-x'))).toBeLessThan(200);
     tick(7500);expect(feed.snapshot().map(m=>m.id)).toEqual(['b']);expect(dispose).toHaveBeenCalledTimes(1);
     feed.configure({layout:'stack'});
     expect(row('b').dataset.danmakuState).toBeUndefined();
     expect(row('b').style.getPropertyValue('--danmaku-x')).toBe('');
     expect(feed.removeMessage('b')).toBe(true);
   }finally{feed.dispose();root.remove();raf.mockRestore();caf.mockRestore();}
 });
});
