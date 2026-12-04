import {expect,it} from 'vitest';
import {createAvatarWorld} from '../src/avatar-world';
import {avatarPlacement} from '../src/avatar-scene';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage} from '../src/chatbus';
const message=(id:string,user='fox'):DisplayMessage=>({id,timestamp:1,platform:'twitch',channelName:'garden',sourceId:'twitch:garden',user:{id:user,name:user,badges:[]},parts:[{type:'text',text:'hello'}]});
const advance=(w:ReturnType<typeof createAvatarWorld>,ms:number)=>{for(let i=0;i<ms;i+=50)w.step(50);};
it('defaults to unlimited lifetime, ages at monotonic deadline, rests then walks out and removes',()=>{
 let now=0;const w=createAvatarWorld({inactivityClock:()=>now});
 try{
  w.receive(message('a'));now=600000;w.step(50);expect(w.size).toBe(1);expect(w.snapshot()[0]?.departure).toBeNull();
  w.configure({inactivityMinutes:10});w.step(50);
  expect(w.snapshot()[0]).toMatchObject({activity:'rest',departure:{phase:'rest',progress:0}});
  advance(w,1200);expect(w.snapshot()[0]?.departure?.phase).toBe('walk');
  advance(w,900);expect(w.snapshot()[0]?.departure?.progress).toBeCloseTo(.5);
  advance(w,900);expect(w.size).toBe(0);
 }finally{w.dispose();}
});
it('only a fresh admitted message cancels aging, retaining identity and refreshing deadline',()=>{
 let now=0;const w=createAvatarWorld({inactivityMinutes:10,inactivityClock:()=>now});
 try{
  w.receive(message('a'));const original=w.snapshot()[0]!;
  now=600000;w.step(50);advance(w,1500);
  w.receive(message('a'));expect(w.snapshot()[0]?.departure?.phase).toBe('walk');
  w.receive(message('b'));expect(w.snapshot()[0]).toMatchObject({id:original.id,color:original.color,departure:null});
  now=1199999;w.step(50);expect(w.snapshot()[0]?.departure).toBeNull();
  now=1200000;w.step(50);expect(w.snapshot()[0]?.departure?.phase).toBe('rest');
  w.configure({inactivityMinutes:0});expect(w.snapshot()[0]?.departure).toBeNull();
  w.removeUser({username:'fox'});expect(w.size).toBe(0);
 }finally{w.dispose();}
});
it('celebration does not wake aging creatures; moderation and capacity still remove immediately',()=>{
 let now=0;const w=createAvatarWorld({inactivityMinutes:10,inactivityClock:()=>now,maxActive:1});
 try{
  w.receive(message('a'));now=600000;w.step(50);
  expect(w.celebrateSocial('raid')).toBe(false);w.celebrate();expect(w.snapshot()[0]?.activity).toBe('rest');
  w.receive(message('b','moss'));expect(w.snapshot().map(a=>a.name)).toEqual(['moss']);
  w.removeSource('twitch:garden');expect(w.size).toBe(0);
 }finally{w.dispose();}
});
it('projects departures fully beyond the nearest edge even on narrow sources',()=>{
 for(const width of [80,120,900])for(const direction of [-1,1] as const){
  const base={x:direction===-1?.1:.9},viewport={width,height:120},options={size:100,showNames:true};
  const initial=avatarPlacement(base,viewport,options);
  const mid=avatarPlacement({...base,departure:{phase:'walk',direction,progress:.5}},viewport,options);
  const end=avatarPlacement({...base,departure:{phase:'walk',direction,progress:1}},viewport,options);
  expect(direction*(mid.x-initial.x)).toBeGreaterThan(0);
  if(direction===-1)expect(end.x+end.margin).toBeLessThan(0);else expect(end.x-end.margin).toBeGreaterThan(width);
 }
});
it('round trips bounded avatar TTL in minutes only',()=>{
 const o=normalizeOptions({avatarInactivityMinutes:20});
 expect(readOptions(writeOptions(o,'avatars'),'avatars').avatarInactivityMinutes).toBe(20);
 expect(readOptions(writeOptions(o,'chat'),'chat').avatarInactivityMinutes).toBe(0);
 expect(normalizeOptions({avatarInactivityMinutes:999}).avatarInactivityMinutes).toBe(60);
});
