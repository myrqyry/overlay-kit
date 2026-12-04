import {afterEach,expect,it,vi} from 'vitest';
import {createAvatarWorld} from '../src/avatar-world';
import {createAvatarScene,avatarSpritePose} from '../src/avatar-scene';
import {createAvatarImageCache} from '../src/avatar-image-cache';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage} from '../src/chatbus';

const message=(id:string,url='/assets/heart.svg',user='moss'):DisplayMessage=>({
 id,timestamp:1,platform:'twitch',channelName:'garden',sourceId:'twitch:garden',
 user:{name:user,username:user,id:user,badges:[]},
 parts:[{type:'emote',emote:{id:'heart',code:'heart',url,overlays:[],modifiers:[]}}]
});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
it('retains only validated artwork for the current thought and clears it on expiry or moderation',()=>{
 const world=createAvatarWorld();
 try{
  world.receive(message('a'));expect(world.snapshot()[0]?.thoughtUrl).toBe(new URL('/assets/heart.svg',document.baseURI).href);
  world.receive(message('b','javascript:alert(1)'));expect(world.snapshot()[0]?.thoughtUrl).toBeNull();
  world.removeMessage('a');expect(world.snapshot()[0]?.thought).toBe('heart');
  world.removeMessage('b');expect(world.snapshot()[0]?.thoughtUrl).toBeNull();
  world.receive(message('c'));for(let i=0;i<50;i++)world.step(50);
  expect(world.snapshot()[0]).toMatchObject({thought:null,thoughtId:null,thoughtUrl:null});
 }finally{world.dispose();}
});
it('chooses deterministic directional stride and blink phases, with sleepy eyes',()=>{
 const actor={id:'moss',face:-1 as const,activity:'wander' as const};
 expect(avatarSpritePose(actor,0)).toMatchObject({face:-1,closedEyes:false});
 const a=avatarSpritePose(actor,0),b=avatarSpritePose(actor,180);
 expect(a.stride).toBe(-b.stride);
 expect(avatarSpritePose({...actor,activity:'rest'},0)).toMatchObject({stride:0,closedEyes:true});
 const idle={...actor,activity:'idle' as const};
 const eyes=Array.from({length:400},(_,i)=>avatarSpritePose(idle,i*16).closedEyes);
 expect(eyes).toContain(true);expect(eyes).toContain(false);
});
it('LRU reuses images, retains failures, rejects unsafe schemes and clears owned references',()=>{
 const made:HTMLImageElement[]=[];
 const cache=createAvatarImageCache(2,()=>{const img=document.createElement('img');made.push(img);return img;});
 expect(cache.get('javascript:bad()')).toBeUndefined();
 cache.get('/a.svg');cache.get('/b.svg');cache.get('/a.svg');expect(made).toHaveLength(2);
 cache.get('/c.svg');expect(made[1]?.hasAttribute('src')).toBe(false);
 cache.get('/a.svg');expect(made).toHaveLength(3);
 cache.get('/b.svg');expect(made).toHaveLength(4);
 cache.clear();expect(made.every(img=>!img.hasAttribute('src'))).toBe(true);
});
it('actual scene flips only body, draws loaded art aspect-correctly and never mirrors labels',()=>{
 let id=0;const pending=new Map<number,FrameRequestCallback>();
 vi.stubGlobal('requestAnimationFrame',(fn:FrameRequestCallback)=>{pending.set(++id,fn);return id;});
 vi.stubGlobal('cancelAnimationFrame',(id:number)=>pending.delete(id));
 const images:HTMLImageElement[]=[];
 const factory=()=>{const img=document.createElement('img');Object.defineProperties(img,{complete:{value:true},naturalWidth:{value:64},naturalHeight:{value:32}});images.push(img);return img;};
 let sign=1;const stack:number[]=[];const labels:number[]=[];const flips:number[]=[];const drawImage=vi.fn();
 const ctx=new Proxy({measureText:()=>({width:20}),save:()=>stack.push(sign),restore:()=>{sign=stack.pop()!;},scale:(x:number)=>{sign*=Math.sign(x);flips.push(sign);},fillText:()=>labels.push(sign),drawImage},{get:(target,key)=>Reflect.get(target,key)??(()=>{})});
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
 const root=document.createElement('div');Object.defineProperties(root,{clientWidth:{value:800},clientHeight:{value:300}});
 const scene=createAvatarScene(root,{expressive:true,thoughtArtwork:true,imageFactory:factory});
 try{
  for(let i=0;i<8;i++)scene.receive(message('id'+i,'/assets/heart.svg','viewer'+i));
  for(let t=0;t<2200;t+=16){const f=[...pending.values()];pending.clear();f.forEach(fn=>fn(t));}
  expect(flips).toContain(-1);expect(labels.every(value=>value===1)).toBe(true);
  expect(drawImage).toHaveBeenCalled();expect(images).toHaveLength(1);
  expect(drawImage.mock.calls.every(args=>args[3]/args[4]===2)).toBe(true);
  scene.clear();expect(pending.size).toBe(0);expect(images[0]?.hasAttribute('src')).toBe(false);
 }finally{scene.dispose();}
});
it('avatar appearance settings are opt-in and round-trip only in avatar sources',()=>{
 const options=normalizeOptions({avatarExpressive:true,avatarThoughtArtwork:true});
 expect(readOptions(writeOptions(options,'avatars'),'avatars')).toMatchObject({avatarExpressive:true,avatarThoughtArtwork:true});
 expect(readOptions(writeOptions(options,'chat'),'chat')).toMatchObject({avatarExpressive:false,avatarThoughtArtwork:false});
});

it('bounds the larger artwork bubble in narrow and short canvases',async()=>{
 const {avatarPlacement}=await import('../src/avatar-scene');
 for(const [width,height] of [[80,60],[120,90],[180,70],[100,160],[320,96]]){
  const p=avatarPlacement({x:.02},{width,height},{size:110,showNames:true,thoughtArtwork:true});
  expect(p.ground-p.size*1.8).toBeGreaterThanOrEqual(0);
  expect(p.x-p.size*1.06).toBeGreaterThanOrEqual(-.001);
 }
});
