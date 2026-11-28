import { afterEach, expect, it, vi } from 'vitest';
import { createAvatarScene } from '../src/avatar-scene';
import type { DisplayMessage } from '../src/chatbus';

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
const message:DisplayMessage={id:'one',timestamp:1,user:{name:'moss',badges:[]},parts:[{type:'text',text:'hello'}]};
function setup(){
  let id=0,hidden=false;
  const pending=new Map<number,FrameRequestCallback>();
  vi.stubGlobal('requestAnimationFrame',(fn:FrameRequestCallback)=>{pending.set(++id,fn);return id;});
  vi.stubGlobal('cancelAnimationFrame',(id:number)=>pending.delete(id));
  vi.spyOn(document,'hidden','get').mockImplementation(()=>hidden);
  const clearRect=vi.fn();
  const ctx=new Proxy({clearRect,measureText:()=>({width:20})},{get:(target,key)=>Reflect.get(target,key)??(()=>{})});
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const root=document.createElement('div');
  const scene=createAvatarScene(root);
  return {scene,pending,clearRect,step(time:number){const frames=[...pending.values()];pending.clear();frames.forEach(fn=>fn(time));},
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
