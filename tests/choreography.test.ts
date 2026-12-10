import {expect,it,vi} from 'vitest';
import {createChoreographyBus, cueRoom, cueIdentity} from '../src/choreography';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import {createAvatarWorld} from '../src/avatar-world';
import type {ChannelLike} from '../src/bridge';
import type {DisplayMessage} from '../src/chatbus';
class Channel implements ChannelLike{
 static rooms=new Map<string,Set<Channel>>();
 onmessage:ChannelLike['onmessage']=null;
 constructor(public name:string){if(!Channel.rooms.has(name))Channel.rooms.set(name,new Set());Channel.rooms.get(name)!.add(this);}
 postMessage(value:unknown){for(const peer of Channel.rooms.get(this.name)??[])if(peer!==this)peer.onmessage?.({data:value} as MessageEvent);}
 close(){Channel.rooms.get(this.name)?.delete(this);}
}
const scope={group:7,profile:'show',rooms:['twitch:garden']};
const cue={effect:'confetti' as const,key:'!hype',label:'!hype',durationMs:6000};
it('delivers one bounded cue per identity and isolates group, profile and room',()=>{
 vi.useFakeTimers();vi.setSystemTime(10000);
 const seen:unknown[]=[];
 const wall=createChoreographyBus({...scope,view:'wall'},()=>{},Channel);
 const chat=createChoreographyBus({...scope,view:'chat'},c=>seen.push(c),Channel);
 const foreign=createChoreographyBus({...scope,profile:'other',view:'chat'},()=>{throw Error('profile leak')},Channel);
 const other=createChoreographyBus({...scope,rooms:['twitch:other'],view:'events'},()=>{throw Error('room leak')},Channel);
 try{
  expect(wall.publish('twitch:garden','command:1','command',cue)).toBe(true);
  expect(seen).toEqual([{...cue,effect:'spotlight',durationMs:6000,kind:'command'}]);
  wall.publish('twitch:garden','command:1','command',cue);expect(seen).toHaveLength(1);
  expect(chat.publish('twitch:garden','command:2','command',cue)).toBe(false);
  expect(wall.publish('twitch:other','command:3','command',cue)).toBe(false);
  vi.advanceTimersByTime(6000);expect(seen.at(-1)).toBeNull();
 }finally{wall.dispose();chat.dispose();foreign.dispose();other.dispose();vi.useRealTimers();}
});
it('rejects stale or malformed packets, expires from sender time and cleans up',()=>{
 vi.useFakeTimers();vi.setSystemTime(10000);
 const seen:unknown[]=[];
 const chat=createChoreographyBus({...scope,view:'chat'},c=>seen.push(c),Channel);
 const wire=new Channel(chat.channelName);
 try{
  const packet={type:'cue',version:1,room:'twitch:garden',id:'a',kind:'event',key:'raid',effect:'confetti',startedAt:8000,durationMs:6000};
  wire.postMessage({...packet,startedAt:0});wire.postMessage({...packet,id:'b',effect:'javascript'});wire.postMessage({...packet,id:'c',room:'twitch:other'});
  expect(seen).toHaveLength(0);
  wire.postMessage(packet);expect(seen[0]).toMatchObject({durationMs:4000,kind:'event'});
  vi.advanceTimersByTime(4000);expect(seen.at(-1)).toBeNull();
  chat.dispose();wire.postMessage({...packet,id:'new',startedAt:14000});expect(seen).toHaveLength(2);expect(vi.getTimerCount()).toBe(0);
 }finally{chat.dispose();wire.close();vi.useRealTimers();}
});
it('requires normalized concrete rooms and bounded stable identities',()=>{
 expect(cueRoom('twitch','Garden')).toBe('twitch:garden');
 expect(cueRoom(undefined,'garden')).toBeNull();
 expect(cueRoom('twitch','')).toBeNull();
 expect(cueIdentity('command','x')).toBe('command:x');
 expect(cueIdentity('command','')).toBeNull();
 expect(cueIdentity('command','x'.repeat(257))).toBeNull();
});
it('celebrates existing avatars without spawning new actors or restoring thoughts',()=>{
 const world=createAvatarWorld();
 const msg:DisplayMessage={id:'one',timestamp:1,user:{name:'fox',badges:[]},parts:[{type:'text',text:'hi'}]};
 world.receive(msg);world.celebrate();expect(world.snapshot()).toMatchObject([{activity:'hop',thought:null}]);world.step(50);expect(world.snapshot()[0]?.hop).toBeGreaterThan(0);world.clear();world.celebrate();expect(world.size).toBe(0);
});
it('round trips independent group opt-ins',()=>{
 const options=normalizeOptions({wallCueGroup:7,chatCueGroup:7,avatarCueGroup:7,eventCueGroup:7});
 expect(readOptions(writeOptions(options,'wall'),'wall')).toMatchObject({wallCueGroup:7,chatCueGroup:0});
 expect(readOptions(writeOptions(options,'avatars'),'avatars').avatarCueGroup).toBe(7);
 expect(normalizeOptions({}).eventCueGroup).toBe(0);
});
it('uses the existing event audio owner only when idle and enabled',async()=>{
 const {createEventOverlay}=await import('../src/events');
 const audio={play:vi.fn(()=> 'played' as const),audition:vi.fn(async()=> 'played' as const),unlock:vi.fn(async()=>true),stop:vi.fn(),dispose:vi.fn()};
 const root=document.createElement('div');
 const overlay=createEventOverlay(root,{audio,sound:'auto',volume:25});
 try{
  expect(overlay.playCueChime()).toBe(true);expect(audio.play).toHaveBeenLastCalledWith('arcade',25);
  overlay.receive({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'live'},event:{type:'raid',id:'raid',occurredAtMs:1,receivedAtMs:1},measurements:{count:20}});
  expect(overlay.playCueChime()).toBe(false);
  overlay.clear();overlay.pause();expect(overlay.playCueChime()).toBe(false);
  overlay.resume();overlay.configure({sound:'off'});expect(overlay.playCueChime()).toBe(false);
 }finally{overlay.dispose();}
});
it('transports only validated optional chimes and uses the existing idle Events audio owner',async()=>{
 const {createEventOverlay}=await import('../src/events');
 vi.useFakeTimers();vi.setSystemTime(10000);
 const heard:unknown[]=[];
 const wall=createChoreographyBus({...scope,view:'wall'},()=>{},Channel);
 const follower=createChoreographyBus({...scope,view:'events'},c=>heard.push(c),Channel);
 const wire=new Channel(follower.channelName);
 const audio={play:vi.fn(()=> 'played' as const),audition:vi.fn(async()=> 'played' as const),unlock:vi.fn(async()=>true),stop:vi.fn(),dispose:vi.fn()};
 const o=createEventOverlay(document.createElement('div'),{audio,sound:'off',volume:25});
 try{
  expect(wall.publish('twitch:garden','command:sound','command',{...cue,sound:'marimba'})).toBe(true);
  expect(heard[0]).toMatchObject({sound:'marimba'});
  vi.advanceTimersByTime(300);
  wire.postMessage({type:'cue',version:1,room:'twitch:garden',id:'bad',kind:'command',key:'!hype',effect:'pulse',startedAt:10000,durationMs:6000,sound:'https://invalid'});
  expect(heard).toHaveLength(1);
  expect(o.playCueChime('marimba')).toBe(true);expect(audio.play).toHaveBeenCalledWith('marimba',25);
  expect(o.playCueChime('off')).toBe(false);
  o.receive({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'live'},event:{type:'raid',id:'raid',occurredAtMs:10000,receivedAtMs:10000},measurements:{count:20}});
  expect(o.playCueChime('marimba')).toBe(false);
 }finally{o.dispose();wall.dispose();follower.dispose();wire.close();vi.useRealTimers();}
});
it('protects coordinated deadlines, allows immediate higher priority, and rejects invalid wire priorities',()=>{
 vi.useFakeTimers();vi.setSystemTime(10000);
 const seen:unknown[]=[];
 const chat=createChoreographyBus({...scope,view:'chat'},c=>seen.push(c),Channel);
 const wire=new Channel(chat.channelName);
 const packet={type:'cue',version:1,room:'twitch:garden',effect:'confetti',durationMs:4000};
 const send=(id:string,kind:string,key:string,priority?:number)=>wire.postMessage({...packet,id,kind,key,startedAt:Date.now(),...(priority!==undefined?{priority}:{})});
 try{
  send('a','command','!hype',1);expect(seen.at(-1)).toMatchObject({priority:1});
  vi.advanceTimersByTime(10);
  send('raid','event','raid',3);expect(seen.at(-1)).toMatchObject({key:'raid',priority:3});
  vi.advanceTimersByTime(250);
  const before=seen.length;
  send('b','command','!hype',1);send('c','chorus','chorus',2);send('bad','command','!hype',3);
  expect(seen).toHaveLength(before);
  vi.advanceTimersByTime(3750);expect(seen.at(-1)).toBeNull();
  send('b','command','!hype',1);expect(seen.at(-1)).toBeNull(); // no replay
  send('fresh','command','!hype');expect(seen.at(-1)).toMatchObject({key:'!hype'});
 }finally{chat.dispose();wire.close();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
});

it('accepts priority-two TikTok activity only for a TikTok room and protects provider celebrations',()=>{
 vi.useFakeTimers();vi.setSystemTime(10000);
 const received:unknown[]=[];
 const s={...scope,rooms:['tiktok:garden','twitch:garden']};
 const wall=createChoreographyBus({...s,view:'wall'},()=>{},Channel);
 const chat=createChoreographyBus({...s,view:'chat'},c=>received.push(c),Channel);
 try{
  const activity={...cue,key:'tiktok-like',priority:2 as const};
  expect(wall.publish('twitch:garden','fake','event',activity)).toBe(false);
  expect(wall.publish('tiktok:garden','like','event',activity)).toBe(true);
  expect(received.at(-1)).toMatchObject({key:'tiktok-like',priority:2});
  expect(wall.publish('twitch:garden','raid','event',{...cue,key:'raid',priority:3})).toBe(true);
  expect(received.at(-1)).toMatchObject({key:'raid',priority:3});
  vi.advanceTimersByTime(300);
  expect(wall.publish('tiktok:garden','like2','event',activity)).toBe(true);
  expect(received.at(-1)).toMatchObject({key:'raid'});
  expect(wall.publish('tiktok:garden','bad','event',{...activity,priority:3})).toBe(false);
 }finally{wall.dispose();chat.dispose();vi.useRealTimers();}
});
