import {expect,it} from 'vitest';
import {createAvatarWorld} from '../src/avatar-world';
import {AVATAR_SPECIES,drawAvatarSprite,resolveAvatarSpecies,avatarHeadOffset} from '../src/avatar-species';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage} from '../src/chatbus';
const msg=(id:string,user:string):DisplayMessage=>({id,timestamp:1,platform:'twitch',channelName:'garden',user:{id:user,name:user,badges:[]},parts:[{type:'text',text:'hi'}]});
it('keeps bunny default, assigns all six deterministically and independently of message order and motion',()=>{
 const a=createAvatarWorld({species:'mixed'}),b=createAvatarWorld({species:'mixed'});
 const users=Array.from({length:48},(_,i)=>'viewer'+i);
 a.configure({maxActive:80});b.configure({maxActive:80});
 try{
  for(const u of users)a.receive(msg(u,u));
  for(const u of [...users].reverse())b.receive(msg(u,u));
  const map=(w:typeof a)=>Object.fromEntries(w.snapshot().map(x=>[x.id,x.species]));
  expect(new Set(Object.values(map(a)))).toEqual(new Set(AVATAR_SPECIES));
  expect(map(a)).toEqual(map(b));
  const before=map(a);for(let i=0;i<100;i++)a.step(16);a.receive(msg('new',users[0]!));
  expect(map(a)).toEqual(before);
  expect(resolveAvatarSpecies('invalid',3)).toBe('bunny');
  expect(createAvatarWorld().snapshot()).toEqual([]);
 }finally{a.dispose();b.dispose();}
});
it('switches fixed and mixed mode in place without changing motion or identity',()=>{
 const w=createAvatarWorld();
 try{
  w.receive(msg('a','fox'));const original=w.snapshot()[0]!;
  expect(original.species).toBe('bunny');
  w.configure({species:'robot'});
  expect(w.snapshot()[0]).toEqual({...original,species:'robot'});
  w.configure({species:'mixed'});const mixed=w.snapshot()[0]!.species;
  w.configure({species:'cat'});expect(w.snapshot()[0]!.species).toBe('cat');
  w.configure({species:'mixed'});expect(w.snapshot()[0]!.species).toBe(mixed);
 }finally{w.dispose();}
});
it('draws six distinct silhouettes within the existing sprite envelope, with tint and expressive poses',()=>{
 const masks=new Set<string>();
 for(const species of AVATAR_SPECIES){
  const draw=(stride:number,closedEyes:boolean)=>{
   const pixels=new Map<string,string>();
   const ctx={fillStyle:'',fillRect(this:{fillStyle:string},x:number,y:number,w:number,h:number){
    expect(x).toBeGreaterThanOrEqual(-28);expect(x+w).toBeLessThanOrEqual(28);
    expect(y).toBeGreaterThanOrEqual(-44);expect(y+h).toBeLessThanOrEqual(0);
    for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)pixels.set(i+','+j,this.fillStyle);
   }} as unknown as CanvasRenderingContext2D;
   drawAvatarSprite(ctx,species,'#123456',{stride,closedEyes,gaze:2,hand:3});
   expect([...pixels.values()]).toContain('#123456');
   return pixels;
  };
  const normal=draw(2,false),rest=draw(0,true);
  masks.add([...normal.keys()].sort().join(';'));
  expect([...normal.entries()]).not.toEqual([...rest.entries()]);
  draw(-2,false);
 }
 expect(masks.size).toBe(6);
});
it('round trips only avatar species settings and rejects unknown names',()=>{
 const o=normalizeOptions({avatarSpecies:'mixed'});
 expect(readOptions(writeOptions(o,'avatars'),'avatars').avatarSpecies).toBe('mixed');
 expect(readOptions(writeOptions(o,'chat'),'chat').avatarSpecies).toBe('bunny');
 expect(normalizeOptions({avatarSpecies:'anything'}).avatarSpecies).toBe('bunny');
});

it('places crown and gem on shorter heads without exceeding the existing grid',()=>{
 expect(avatarHeadOffset('slime')).toBe(13);expect(avatarHeadOffset('frog')).toBe(6);
 for(const species of AVATAR_SPECIES)expect(avatarHeadOffset(species)).toBeGreaterThanOrEqual(0);
});
