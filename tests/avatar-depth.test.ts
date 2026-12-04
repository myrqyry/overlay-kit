import {expect,it} from 'vitest';
import {createAvatarWorld} from '../src/avatar-world';
import {avatarPlacement,orderAvatarDepth} from '../src/avatar-scene';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage} from '../src/chatbus';
const msg=(id:string,user:string):DisplayMessage=>({id,timestamp:1,platform:'twitch',channelName:'garden',user:{id:user,name:user,badges:[]},parts:[{type:'text',text:'hello'}]});
it('assigns stable depth independently of admission order, species, motion and re-admission',()=>{
 const a=createAvatarWorld(),b=createAvatarWorld({species:'mixed'});
 const names=Array.from({length:24},(_,i)=>'viewer'+i);
 try{
  for(const n of names)a.receive(msg(n,n));
  for(const n of [...names].reverse())b.receive(msg(n,n));
  const depths=(w:typeof a)=>Object.fromEntries(w.snapshot().map(x=>[x.id,x.depth]));
  expect(depths(a)).toEqual(depths(b));
  const before=depths(a);
  expect(new Set(Object.values(before)).size).toBeGreaterThan(8);
  expect(Object.values(before).every(x=>x>=0&&x<=1)).toBe(true);
  for(let i=0;i<100;i++)a.step(50);
  a.removeUser({username:names[0]});a.receive(msg('return',names[0]!));
  expect(depths(a)).toEqual(before);
 }finally{a.dispose();b.dispose();}
});
it('sorts back to front with stable ties, promoting jumps and then visible thoughts',()=>{
 const w=createAvatarWorld();
 try{
  for(const n of ['a','b','c','d','e'])w.receive(msg(n,n));
  const actors=w.snapshot().map((a,i)=>({...a,depth:[.8,.2,.1,.05,.2][i]!,hop:i===2?.1:0,thought:i===3?'hello':null,thoughtKind:i===3?'speech' as const:null}));
  const names=(a:typeof actors)=>a.map(x=>x.name);
  expect(names(orderAvatarDepth(actors,true))).toEqual(['b','e','a','c','d']);
  expect(names(orderAvatarDepth([...actors].reverse(),true))).toEqual(['b','e','a','c','d']);
  expect(names(actors)).toEqual(['a','b','c','d','e']);
  expect(orderAvatarDepth(actors,false)).toBe(actors);
  expect(names(orderAvatarDepth(actors.map(a=>({...a,thought:null,hop:0})),true))).toEqual(['d','c','b','e','a']);
 }finally{w.dispose();}
});
it('reserves a narrow depth band without clipping speech or names in short sources',()=>{
 for(const [width,height] of [[80,60],[120,90],[240,160],[900,300]]){
  const options={size:110,showNames:true,speechBubbles:true,layeredDepth:true};
  const rear=avatarPlacement({x:.1,depth:0},{width,height},options);
  const front=avatarPlacement({x:.1,depth:1},{width,height},options);
  expect(front.ground-rear.ground).toBeGreaterThan(0);
  expect(front.ground-rear.ground).toBeLessThanOrEqual(24);
  expect(rear.ground-rear.size*2).toBeGreaterThanOrEqual(0);
  expect(front.ground+32).toBeLessThanOrEqual(height);
  expect(rear.size).toBe(front.size);
  expect(rear.x-rear.margin).toBeGreaterThanOrEqual(-.001);
 }
});
it('defaults off and isolates the setting to avatars',()=>{
 const o=normalizeOptions({avatarLayeredDepth:true});
 expect(readOptions(writeOptions(o,'avatars'),'avatars').avatarLayeredDepth).toBe(true);
 expect(readOptions(writeOptions(o,'chat'),'chat').avatarLayeredDepth).toBe(false);
 expect(normalizeOptions({}).avatarLayeredDepth).toBe(false);
});
