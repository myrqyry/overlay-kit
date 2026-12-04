import {expect,it} from 'vitest';
import {createEmoteWall} from '../src/views';
import {advanceWallCollisions,type CollisionBody} from '../src/wall-collisions';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage} from '../src/chatbus';
const zone={x:30,y:20,width:40,height:60};
const overlap=(b:{x:number;y:number;width:number;height:number},z:{x:number;y:number;width:number;height:number})=>
 b.x<z.x+z.width&&b.x+b.width>z.x&&b.y<z.y+z.height&&b.y+b.height>z.y;
it('rebounds rather than crossing a reserved rectangle and keeps separated bodies out',()=>{
 const obstacle={x:120,y:60,width:160,height:180};
 const a:CollisionBody={x:85,y:100,width:30,height:30,vx:200,vy:0};
 advanceWallCollisions([a],400,300,.05,obstacle);
 expect(a.x).toBeLessThanOrEqual(90);expect(a.vx).toBeLessThan(0);
 const b={...a,x:95,vx:10};
 for(let i=0;i<100;i++){
  advanceWallCollisions([a,b],400,300,.05,obstacle);
  expect(overlap(a,obstacle)).toBe(false);expect(overlap(b,obstacle)).toBe(false);
 }
});
it('bounds impossible placement and repairs an overlapping body after resizing',()=>{
 const a={x:160,y:100,width:40,height:40,vx:40,vy:20};
 advanceWallCollisions([a],400,300,0,{x:120,y:60,width:160,height:180});
 expect(overlap(a,{x:120,y:60,width:160,height:180})).toBe(false);
 advanceWallCollisions([a],20,20,.05,{x:0,y:0,width:20,height:20});
 expect(Number.isFinite(a.x+a.y+a.vx+a.vy)).toBe(true);
});
it('relocates wide mounted art, hides when no fit exists, restores on disable and releases clip ownership',()=>{
 const root=document.createElement('div');
 Object.defineProperties(root,{clientWidth:{value:400},clientHeight:{value:300}});
 root.style.clipPath='inset(0px)';
 const wall=createEmoteWall(root,{motion:'still',maxActive:40,ttlMs:60000,safeZone:zone});
 const msg=(id:string):DisplayMessage=>({id,timestamp:1,user:{name:'fox',badges:[]},parts:[{type:'emote',emote:{id,code:id,url:'/assets/heart.svg',overlays:[],modifiers:[]}}]});
 try{
  for(let i=0;i<20;i++)wall.receive(msg('m'+i));
  const items=Array.from(root.querySelectorAll<HTMLElement>('[data-wall-item]'));
  for(const item of items)Object.defineProperties(item,{offsetWidth:{value:70},offsetHeight:{value:40}});
  wall.configure({spawn:'full'});
  expect(root.style.clipPath).toContain('evenodd');
  for(const item of items)expect(overlap({x:parseFloat(item.style.left),y:parseFloat(item.style.top),width:70,height:40},{x:120,y:60,width:160,height:180})).toBe(false);
  wall.configure({safeZone:{x:0,y:0,width:100,height:100}});
  expect(items.every(item=>item.style.visibility==='hidden')).toBe(true);
  wall.configure({safeZone:null});
  expect(items.every(item=>item.style.visibility==='')).toBe(true);
  expect(root.style.clipPath).toBe('inset(0px)');
 }finally{wall.dispose();}
 expect(root.style.clipPath).toBe('inset(0px)');
});
it('validates and round-trips independent wall controls, defaulting to disabled',()=>{
 const opts=normalizeOptions({wallSafeZone:true,wallSafeX:90,wallSafeY:80,wallSafeWidth:50,wallSafeHeight:50});
 expect(readOptions(writeOptions(opts,'wall'),'wall')).toMatchObject({wallSafeZone:true,wallSafeX:90,wallSafeY:80,wallSafeWidth:50,wallSafeHeight:50});
 expect(readOptions(writeOptions(opts,'chat'),'chat').wallSafeZone).toBe(false);
 expect(normalizeOptions({}).wallSafeZone).toBe(false);
});

it('prevents tunneling through a narrow obstacle and clamps percentage edges',async()=>{
 const {normalizeWallSafeZone,projectWallSafeZone,outsideWallZone}=await import('../src/wall-exclusion');
 const z=normalizeWallSafeZone({x:90,y:80,width:40,height:40});
 expect(z).toEqual({x:90,y:80,width:10,height:20});
 expect(projectWallSafeZone(z,400,300)).toEqual({x:360,y:240,width:40,height:60});
 expect(normalizeWallSafeZone({x:NaN,y:0,width:20,height:20})).toBeNull();
 const a={x:20,y:20,width:5,height:5,vx:3000,vy:0};
 advanceWallCollisions([a],400,300,.05,{x:80,y:0,width:1,height:300});
 expect(a.x).toBe(75);expect(a.vx).toBeLessThan(0);
 expect(outsideWallZone({x:0,y:0,width:100,height:100},100,100,{x:50,y:50,width:10,height:10})).toBeNull();
});
