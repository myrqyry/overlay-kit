import { afterEach, expect, it, vi } from 'vitest';
import { createAvatarScene, type AvatarSceneOptions } from '../src/avatar-scene';
import type { DisplayMessage } from '../src/chatbus';

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
const message:DisplayMessage={id:'one',timestamp:1,user:{name:'moss',badges:[]},parts:[{type:'text',text:'hello'}]};
function setup(options:AvatarSceneOptions={}){
  let id=0,hidden=false;
  const pending=new Map<number,FrameRequestCallback>();
  vi.stubGlobal('requestAnimationFrame',(fn:FrameRequestCallback)=>{pending.set(++id,fn);return id;});
  vi.stubGlobal('cancelAnimationFrame',(id:number)=>pending.delete(id));
  vi.spyOn(document,'hidden','get').mockImplementation(()=>hidden);
  const clearRect=vi.fn(),measureText=vi.fn(()=>({width:20}));
  const ctx=new Proxy({clearRect,measureText},{get:(target,key)=>Reflect.get(target,key)??(()=>{})});
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const root=document.createElement('div');
  Object.defineProperties(root,{clientWidth:{value:1200},clientHeight:{value:600}});
  const scene=createAvatarScene(root,options);
  return {scene,pending,clearRect,measureText,step(time:number){const frames=[...pending.values()];pending.clear();frames.forEach(fn=>fn(time));},
    hide(value:boolean){hidden=value;document.dispatchEvent(new Event('visibilitychange'));}};
}
it('sleeps when empty, wakes for viewers, clears the final pixels and sleeps again',()=>{
  const {scene,pending,clearRect,step}=setup();
  try{
    expect(pending.size).toBe(0);
    scene.receive(message);expect(pending.size).toBe(1);
    step(16);expect(pending.size).toBe(1);
    scene.removeUser({username:'moss'});
    expect(pending.size).toBe(0);
    expect(clearRect).toHaveBeenCalledTimes(2);
    scene.receive({...message,id:'two'});expect(pending.size).toBe(1);
    scene.clear();expect(pending.size).toBe(0);
  }finally{scene.dispose();}
});
it('pauses hidden scenes, resumes once, and never wakes after disposal',()=>{
  const {scene,pending,step,hide}=setup();
  try{
    scene.receive(message);step(16);
    hide(true);expect(pending.size).toBe(0);
    scene.receive({...message,id:'two'});expect(pending.size).toBe(0);
    hide(false);expect(pending.size).toBe(1);
    step(100000);expect(pending.size).toBe(1);
    scene.dispose();hide(true);hide(false);
    expect(pending.size).toBe(0);
  }finally{scene.dispose();}
});

it('reuses font-specific text widths, and measures changed names and thoughts separately',()=>{
 const {scene,step,measureText}=setup({palette:{background:'#000',foreground:'#fff',accent:'#ccc'}});
 try{
  scene.receive({...message,user:{...message.user,id:'viewer'}});
  step(16);step(32);step(48);
  expect(measureText.mock.calls).toHaveLength(1);
  scene.receive({...message,id:'emote',user:{...message.user,id:'viewer'},parts:[{type:'emote',emote:{id:'moss',code:'moss',url:'/moss.svg',overlays:[],modifiers:[]}}]});
  step(64);step(80);
  expect(measureText.mock.calls).toHaveLength(2);
  scene.receive({...message,id:'rename',user:{...message.user,id:'viewer',name:'new name'}});
  step(96);expect(measureText.mock.calls).toHaveLength(3);
  scene.clear();scene.receive({...message,id:'return',user:{...message.user,id:'viewer'}});step(112);
  expect(measureText.mock.calls).toHaveLength(4);
 }finally{scene.dispose();}
});
it('bounds the text cache and invalidates measurements when fonts finish loading',()=>{
 const fonts=new EventTarget();
 Object.defineProperty(document,'fonts',{configurable:true,value:fonts});
 const {scene,step,measureText}=setup({maxActive:1,palette:{background:'#000',foreground:'#fff',accent:'#ccc'}});
 try{
  for(let i=0;i<270;i++){scene.receive({...message,id:'id'+i,user:{...message.user,id:String(i),name:'Viewer '+i}});step(i*16);}
  expect(measureText.mock.calls).toHaveLength(270);
  scene.receive({...message,id:'old',user:{...message.user,id:'0',name:'Viewer 0'}});step(5000);
  expect(measureText.mock.calls).toHaveLength(271);
  step(5016);expect(measureText.mock.calls).toHaveLength(271);
  fonts.dispatchEvent(new Event('loadingdone'));step(5032);
  expect(measureText.mock.calls).toHaveLength(272);
 }finally{scene.dispose();Reflect.deleteProperty(document,'fonts');}
});
