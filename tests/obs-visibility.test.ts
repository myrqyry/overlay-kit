import { afterEach, expect, it, vi } from 'vitest';
import { createAvatarScene } from '../src/avatar-scene';
import { createWallCollisions } from '../src/wall-collisions';
import { mountBoilingInk } from '../src/wall-boiling-ink';
import { createRuntimeDiagnostics } from '../demo/runtime-diagnostics';
import type { DisplayMessage } from '../src/chatbus';

const showing = (visible:boolean) => window.dispatchEvent(new CustomEvent('obsSourceVisibleChanged',{detail:{visible}}));
const message:DisplayMessage={id:'first',timestamp:1,user:{name:'moss',badges:[]},parts:[{type:'text',text:'hello'}]};
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers();document.body.replaceChildren();});

it('pauses avatar, collision, diagnostics and ink work while retaining live state and resumes once',()=>{
  vi.useFakeTimers();
  vi.stubGlobal('obsstudio',{});
  vi.spyOn(document,'hidden','get').mockReturnValue(false);
  const frames=new Map<number,FrameRequestCallback>();
  let id=0;
  vi.stubGlobal('requestAnimationFrame',(fn:FrameRequestCallback)=>{frames.set(++id,fn);return id;});
  vi.stubGlobal('cancelAnimationFrame',(id:number)=>frames.delete(id));
  vi.stubGlobal('IntersectionObserver',class{
    constructor(private callback:IntersectionObserverCallback){}
    observe(){this.callback([{isIntersecting:true} as IntersectionObserverEntry],this as unknown as IntersectionObserver);}
    disconnect(){}
  });
  const ctx=new Proxy({measureText:()=>({width:20})},{get:(target,key)=>Reflect.get(target,key)??(()=>{})});
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const root=document.createElement('div');document.body.append(root);
  Object.defineProperties(root,{clientWidth:{value:640},clientHeight:{value:360}});
  const avatars=createAvatarScene(root);
  const collisions=createWallCollisions(root);
  const ink=mountBoilingInk(root);
  const debug=createRuntimeDiagnostics(root,'wall',()=>0);
  const sprite=document.createElement('span');root.append(sprite);
  Object.defineProperties(sprite,{offsetWidth:{value:32},offsetHeight:{value:32}});
  try{
    avatars.receive(message);
    collisions.setEnabled(true);collisions.track('one',sprite);
    expect(frames.size).toBe(3);
    expect(vi.getTimerCount()).toBe(1);
    window.dispatchEvent(new CustomEvent('obsSourceActiveChanged',{detail:{active:false}}));
    expect(frames.size).toBe(3); // Preview remains visible.
    showing(false);
    expect(frames.size).toBe(0);expect(vi.getTimerCount()).toBe(0);
    avatars.receive({...message,id:'second',user:{...message.user,name:'fern'}});
    collisions.track('two',sprite);
    expect(avatars.snapshot()).toHaveLength(2);
    expect(frames.size).toBe(0);expect(vi.getTimerCount()).toBe(0);
    avatars.removeUser({username:'moss'});
    expect(avatars.snapshot()).toHaveLength(1);
    showing(true);showing(true);
    expect(frames.size).toBe(3);expect(vi.getTimerCount()).toBe(1);
  }finally{avatars.dispose();collisions.dispose();ink();debug.dispose();}
  showing(false);showing(true);
  expect(frames.size).toBe(0);expect(vi.getTimerCount()).toBe(0);
});

it('pauses recursive and constellation fields, including new anchors while hidden',async()=>{
  const {createRecursiveField}=await import('../src/wall-recursion');
  const {createConstellationField}=await import('../src/wall-constellation');
  const {createResizePool}=await import('../src/resize-pool');
  const {gsap}=await import('gsap');
  vi.spyOn(document,'hidden','get').mockReturnValue(false);
  const frames=new Map<number,FrameRequestCallback>();
  let id=0;
  vi.stubGlobal('requestAnimationFrame',(fn:FrameRequestCallback)=>{frames.set(++id,fn);return id;});
  vi.stubGlobal('cancelAnimationFrame',(id:number)=>frames.delete(id));
  const add=vi.spyOn(gsap.ticker,'add').mockImplementation(fn=>fn);
  const remove=vi.spyOn(gsap.ticker,'remove').mockImplementation(()=>{});
  const ctx=new Proxy({},{get:()=>()=>{}});
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const root=document.createElement('div');document.body.append(root);
  Object.defineProperties(root,{clientWidth:{value:640},clientHeight:{value:360}});
  const sprite=document.createElement('span');root.append(sprite);
  const recursive=createRecursiveField(root,createResizePool());
  const field=createConstellationField(root,createResizePool());
  try{
    recursive.setEnabled(true);field.setEnabled(true);
    recursive.track('one',sprite,sprite);recursive.anchor('one',100,100,32,32,0,1);
    field.track('one',sprite);field.anchor('one',100,100,32,32);
    expect(frames.size).toBe(1);expect(add).toHaveBeenCalledTimes(1);
    showing(false);expect(frames.size).toBe(0);expect(remove).toHaveBeenCalledTimes(1);
    recursive.track('two',sprite,sprite);recursive.anchor('two',120,100,32,32,0,1);
    field.track('two',sprite);field.anchor('two',120,100,32,32);
    expect(frames.size).toBe(0);expect(add).toHaveBeenCalledTimes(1);
    showing(true);expect(frames.size).toBe(1);expect(add).toHaveBeenCalledTimes(2);
  }finally{recursive.dispose();field.dispose();}
  showing(false);showing(true);
  expect(frames.size).toBe(0);expect(add).toHaveBeenCalledTimes(2);
});

it('shares listeners and combines document visibility with valid OBS showing events',async()=>{
  const {observeSurfaceVisibility}=await import('../src/obs-visibility');
  let hidden=false;
  vi.spyOn(document,'hidden','get').mockImplementation(()=>hidden);
  const a=vi.fn(),b=vi.fn();
  const first=observeSurfaceVisibility(document,a),second=observeSurfaceVisibility(document,b);
  try{
    showing(false);
    expect(first.visible()).toBe(false);expect(second.visible()).toBe(false);
    showing(false);window.dispatchEvent(new CustomEvent('obsSourceVisibleChanged',{detail:{visible:'true'}}));
    expect(a).toHaveBeenCalledTimes(1);
    hidden=true;document.dispatchEvent(new Event('visibilitychange'));
    showing(true);expect(second.visible()).toBe(false);
    first.dispose();
    hidden=false;document.dispatchEvent(new Event('visibilitychange'));
    expect(second.visible()).toBe(true);expect(a).toHaveBeenCalledTimes(1);expect(b).toHaveBeenCalledTimes(2);
  }finally{first.dispose();second.dispose();}
});

it('allows the native pause override without disabling ordinary document visibility',async()=>{
  const {observeSurfaceVisibility}=await import('../src/obs-visibility');
  const original=location.href;
  let hidden=false;
  vi.spyOn(document,'hidden','get').mockImplementation(()=>hidden);
  history.replaceState(null,'','?obsPause=0');
  const changed=vi.fn();
  const visibility=observeSurfaceVisibility(document,changed);
  try{
    showing(false);expect(visibility.visible()).toBe(true);
    expect(changed).not.toHaveBeenCalled();
    hidden=true;document.dispatchEvent(new Event('visibilitychange'));
    expect(visibility.visible()).toBe(false);expect(changed).toHaveBeenCalledTimes(1);
  }finally{visibility.dispose();history.replaceState(null,'',original);}
});
