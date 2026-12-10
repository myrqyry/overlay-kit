import {afterEach,expect,it,vi} from 'vitest';
import {createChatFeed,createEmoteWall} from '../src/views';
import type {DisplayMessage} from '../src/chatbus';
const msg=(id:string,sourceId='twitch:room',username='viewer'):DisplayMessage=>({id,sourceId,timestamp:1,user:{name:username,username,badges:[]},parts:[{type:'emote',emote:{id:'smile',code:'Smile',url:'/smile.svg',overlays:[],modifiers:[]}}]});
function setup(){
 const frames=new Map<number,FrameRequestCallback>();let n=0;
 vi.stubGlobal('requestAnimationFrame',(fn:FrameRequestCallback)=>{frames.set(++n,fn);return n;});
 vi.stubGlobal('cancelAnimationFrame',(id:number)=>frames.delete(id));
 vi.spyOn(document,'hidden','get').mockReturnValue(false);
 const root=document.createElement('div');document.body.append(root);
 return {root,frames,step(){const callbacks=[...frames.values()];frames.clear();callbacks.forEach(fn=>fn(16));}};
}
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();document.body.replaceChildren();});
it('only constructs surviving chat rows in a single fragment, with immediate pending moderation and identity patches',()=>{
 const f=setup(),render=vi.fn((m:DisplayMessage)=>{const element=document.createElement('div');element.textContent=m.user.badges[0]?.name??m.id;return {element};});
 const chat=createChatFeed(f.root,{batching:true,maxActive:3,renderMessage:render});
 try{
  for(let i=0;i<100;i++)expect(chat.receive(msg(String(i)))).toBe(true);
  expect(chat.receive(msg('99'))).toBe(false);
  expect(render).not.toHaveBeenCalled();expect(f.root.childElementCount).toBe(0);expect(f.frames.size).toBe(1);
  chat.removeMessage('98');chat.updateBadges('99',[{id:'mod',name:'Moderator',provider:'twitch',url:'/mod.svg'}]);
  const append=vi.spyOn(f.root,'append');f.step();
  expect(render.mock.calls.map(([m])=>m.id)).toEqual(['97','99']);
  expect(append).toHaveBeenCalledTimes(1);expect(append.mock.calls[0]?.[0]).toBeInstanceOf(DocumentFragment);
  expect(f.root.textContent).toBe('97Moderator');
  chat.receive(msg('other','kick:room'));chat.removeSource('kick:room');expect(f.frames.size).toBe(0);
  chat.receive(msg('again'));chat.clear();expect(f.root.childElementCount).toBe(0);expect(f.frames.size).toBe(0);
 }finally{chat.dispose();}expect(f.frames.size).toBe(0);
});
it('caps pending wall artwork, keeps mounted exits and removes queued users without creating art',()=>{
 const f=setup(),render=vi.fn(()=>({element:document.createElement('span')}));
 const wall=createEmoteWall(f.root,{batching:true,maxActive:2,renderArtwork:render,wallExit:'fade'});
 try{
  wall.receive(msg('mounted'));f.step();
  for(let i=0;i<80;i++)wall.receive(msg('burst'+i,'twitch:room',i===79?'removed':'viewer'));
  wall.removeUser({username:'removed'});expect(render).toHaveBeenCalledTimes(1);
  f.step();expect(render).toHaveBeenCalledTimes(2);
  expect(wall.snapshot().map(x=>x.id)).toEqual(['mounted:emote:0','burst78:emote:0']);
  wall.receive(msg('next'));f.step();expect(f.root.querySelectorAll('[data-wall-phase=exiting]')).toHaveLength(1);
  wall.receive(msg('unmounted'));wall.dispose();f.step();expect(render).toHaveBeenCalledTimes(3);expect(f.root.querySelectorAll('[data-wall-item]')).toHaveLength(0);
 }finally{wall.dispose();}
});
it('honors drop-new, explicit snapshot reads and hidden-source admission without stale queued work',()=>{
 const f=setup(),chat=createChatFeed(f.root,{batching:true,maxActive:2,overflow:'drop-new'});
 try{
  expect(chat.receive(msg('a'))).toBe(true);expect(chat.receive(msg('b'))).toBe(true);expect(chat.receive(msg('c'))).toBe(false);
  expect(chat.snapshot().map(x=>x.id)).toEqual(['a','b']);
  chat.removeMessage('a');chat.receive(msg('d'));
  window.dispatchEvent(new CustomEvent('obsSourceVisibleChanged',{detail:{visible:false}}));
  expect(chat.snapshot().map(x=>x.id)).toEqual(['b','d']);
  chat.removeMessage('b');chat.receive(msg('e'));expect(f.root.querySelector('[data-message-id=e]')).not.toBeNull();
 }finally{chat.dispose();}
});

it('finishes newly admitted chat paint geometry in the admission frame',()=>{
 const f=setup();
 const chat=createChatFeed(f.root,{batching:true,nameplateStyle:'floating',messageOutline:3.5,enter:'none'});
 try{
  chat.receive(msg('paint'));
  expect(f.frames.size).toBe(1);
  f.step();
  expect(f.root.querySelector('[data-message-id=paint]')).not.toBeNull();
  expect(f.frames.size).toBe(0);
 }finally{chat.dispose();}
});
