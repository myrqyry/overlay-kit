import {expect,it,vi,afterEach} from 'vitest';
import {createAvatarWorld} from '../src/avatar-world';
import {parseAvatarCommand} from '../src/avatar-commands';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage} from '../src/chatbus';
const msg=(id:string,user:string,text:string,sourceId='twitch:garden'):DisplayMessage=>({id,timestamp:1,platform:'twitch',channelName:sourceId.split(':')[1],sourceId,user:{id:user,username:user,name:user,badges:[]},parts:[{type:'text',text}]});
let now=0;
const clock=()=>now;
const advance=(w:ReturnType<typeof createAvatarWorld>,ms:number)=>{for(let i=0;i<ms;i+=50)w.step(50);now+=ms;};
afterEach(()=>{now=0;vi.restoreAllMocks();});
it('accepts only complete commands and normalized mentions, not mixed artwork or extra words',()=>{
 expect(parseAvatarCommand(msg('1','fox',' !JUMP '))).toEqual({kind:'jump'});
 expect(parseAvatarCommand({...msg('2','fox',''),parts:[{type:'text',text:'!greet '},{type:'mention',text:'@Moss',username:'Moss'}]})).toEqual({kind:'greet',target:'moss'});
 for(const text of ['hi !jump','!jump now','!greet','!greet @a @b','!dance!','!greet @','!wave\nhi'])expect(parseAvatarCommand(msg('x','fox',text))).toBeNull();
 expect(parseAvatarCommand({...msg('x','fox','!jump'),parts:[{type:'text',text:'!jump'},{type:'emote',emote:{id:'a',code:'a',url:'/a',overlays:[],modifiers:[]}}]})).toBeNull();
});
it('commands default off; opt-in actions are bounded, not interrupted by ordinary chat or rapid commands',()=>{
 const w=createAvatarWorld({commandClock:clock});
 try{
  w.receive(msg('1','fox','!sleep'));expect(w.snapshot()[0]?.command).toBeNull();
  w.configure({commands:true});w.receive(msg('2','fox','!sleep'));expect(w.snapshot()[0]).toMatchObject({command:'sleep',activity:'rest'});
  w.receive(msg('3','fox','hello'));w.receive(msg('4','fox','!jump'));
  expect(w.snapshot()[0]).toMatchObject({command:'sleep',activity:'rest'});
  advance(w,5000);w.receive(msg('5','fox','!jump'));expect(w.snapshot()[0]).toMatchObject({command:'jump',activity:'hop'});
  advance(w,300);expect(w.snapshot()[0]!.hop).toBeGreaterThan(0);
  advance(w,4700);w.receive(msg('6','fox','!dance'));expect(w.snapshot()[0]).toMatchObject({command:'dance',activity:'dance'});
  w.removeMessage('6');expect(w.snapshot()[0]?.command).toBeNull();
  w.receive(msg('6','fox','!dance'));expect(w.snapshot()[0]?.command).toBeNull();
  advance(w,5000);w.receive(msg('7','fox','!wave'));expect(w.snapshot()[0]).toMatchObject({command:'wave',activity:'wave'});
  w.configure({commands:false});expect(w.snapshot()[0]?.command).toBeNull();
 }finally{w.dispose();}
});
it('greets only an existing unique other viewer in the same source, without controlling the target',()=>{
 const w=createAvatarWorld({commandClock:clock,commands:true});
 try{
  w.receive(msg('m','moss','hi','twitch:other'));
  w.receive(msg('f','fox','!greet @moss'));expect(w.snapshot()).toHaveLength(1);
  w.receive(msg('m2','moss','hi'));
  const target=w.snapshot().find(a=>a.username==='moss'&&a.sourceId==='twitch:garden')!;
  w.receive(msg('f2','fox','!greet @moss'));
  expect(w.snapshot().find(a=>a.username==='fox')).toMatchObject({command:'greet',activity:'greet'});
  expect(w.snapshot().find(a=>a.username==='moss'&&a.sourceId==='twitch:garden')).toEqual(target);
 }finally{w.dispose();}
});
it('retains bounded identity cooldown across eviction and ignores replayed actions',()=>{
 const w=createAvatarWorld({commandClock:clock,commands:true,maxActive:1});
 try{
  w.receive(msg('a','fox','!wave'));w.receive(msg('b','moss','hi'));
  w.receive(msg('c','fox','!dance'));expect(w.snapshot()[0]?.name).toBe('moss');
  w.receive(msg('d','fox','!jump'),false);expect(w.snapshot()[0]?.command).toBeNull();
  advance(w,5000);w.receive(msg('e','fox','!dance'));expect(w.snapshot()[0]?.command).toBe('dance');
 }finally{w.dispose();}
});
it('round-trips independent opt-in commands',()=>{
 const o=normalizeOptions({avatarCommands:true});
 expect(readOptions(writeOptions(o,'avatars'),'avatars').avatarCommands).toBe(true);
 expect(readOptions(writeOptions(o,'chat'),'chat').avatarCommands).toBe(false);
});

it('allows a personal species choice only in mixed mode and shares the action cooldown',()=>{
 const w=createAvatarWorld({commandClock:clock,commands:true,species:'mixed'});
 try{
  w.receive(msg('a','fox','!species robot'));expect(w.snapshot()[0]?.species).toBe('robot');
  w.receive(msg('b','fox','!species cat'));expect(w.snapshot()[0]?.species).toBe('robot');
  w.configure({species:'frog'});expect(w.snapshot()[0]?.species).toBe('frog');
  w.configure({species:'mixed'});expect(w.snapshot()[0]?.species).toBe('robot');
  advance(w,5000);w.receive(msg('c','fox','!species cat'));expect(w.snapshot()[0]?.species).toBe('cat');
  w.configure({commands:false});const reference=createAvatarWorld({species:'mixed'});reference.receive(msg('z','fox','hi'));expect(w.snapshot()[0]?.species).toBe(reference.snapshot()[0]?.species);reference.dispose();
 }finally{w.dispose();}
});

it('recovers cooldown after an empty scene and clears a deleted species choice',()=>{
 const w=createAvatarWorld({commandClock:clock,commands:true,species:'mixed'});
 try{
  w.receive(msg('a','fox','!species robot'));w.removeUser({username:'fox'});
  now=4999;w.receive(msg('b','fox','!wave'));expect(w.size).toBe(0);
  now=5000;w.receive(msg('c','fox','!species cat'));expect(w.snapshot()[0]?.species).toBe('cat');
  w.removeMessage('c');
  const r=createAvatarWorld({species:'mixed'});r.receive(msg('d','fox','hi'));expect(w.snapshot()[0]?.species).toBe(r.snapshot()[0]?.species);r.dispose();
 }finally{w.dispose();}
});
