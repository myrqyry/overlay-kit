import {afterEach,expect,it,vi} from 'vitest';
import {mountOverlaySource,type ManagedOverlaySource} from '../demo/overlay-source-runtime';
import {readOptions} from '../src/options';
import type {SharedPacket} from '../src/shared-browser-transport';
import {sampleMessage} from '../demo/sample';
import {sampleSocialSignal} from '../demo/sample-events';
import {createStageCueHub} from '../src/stage-cues';
import type {ChannelLike} from '../src/bridge';
const mounts:Array<ReturnType<typeof mountOverlaySource>>=[];
afterEach(()=>{for(const mount of mounts.splice(0))mount.dispose();document.body.replaceChildren();vi.restoreAllMocks();});
function setup(view:'wall'|'chat',query:string,cueConstructor?:ManagedOverlaySource['cueConstructor']){
 const surface=document.createElement('section'),root=document.createElement('main');
 surface.append(root);document.body.append(surface);
 let receive:(packet:SharedPacket)=>void=()=>{};
 const close=vi.fn();
 const mount=mountOverlaySource({root,surface,view,sourceSearch:query,managed:{cueConstructor,subscribe(callback){receive=callback;return {dispose:close};}}});
 mounts.push(mount);
 return {surface,root,mount,close,send:(packet:SharedPacket)=>receive(packet)};
}
it('isolates independently mounted source settings, admission, moderation and teardown',async()=>{
 const a=setup('chat','?font=20&chatPalette=original'),b=setup('wall','?wallSize=32&motion=still');
 const message={...sampleMessage(0),id:'mount-one',sourceId:'twitch:garden'};
 const packet:SharedPacket={type:'event',value:{type:'message',message}};
 a.send(packet);b.send(packet);
 // Live sources commit their admitted visual rows on the next frame.
 await new Promise<void>(resolve=>setTimeout(resolve,1000));
 await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
 const row=a.root.querySelector('.overlay-chat-message')!;
 expect(row).toBeTruthy();
 expect(b.root.querySelector('[data-wall-item]')).toBeTruthy();
 a.mount.applySettings(readOptions('?font=36&chatCrispKey=1','chat'));
 expect(a.root.querySelector('.overlay-chat-message')).toBe(row);
 expect(a.surface.dataset.crispKey).toBe('true');
 expect(b.surface.dataset.crispKey).toBeUndefined();
 expect(document.body.dataset.crispKey).toBeUndefined();
 a.send({type:'event',value:{type:'delete',messageId:message.id}});
 expect(a.root.querySelector('.overlay-chat-message')).toBeNull();
 expect(b.root.querySelector('[data-wall-item]')).toBeTruthy();
 a.mount.dispose();a.mount.dispose();
 expect(a.close).toHaveBeenCalledTimes(1);
 a.send(packet);a.mount.applySettings(readOptions('?font=50','chat'));
 expect(a.root.children.length).toBe(0);
 expect(a.surface.dataset.crispKey).toBeUndefined();
 expect(b.close).not.toHaveBeenCalled();
 b.mount.dispose();
 expect(b.root.children.length).toBe(0);
});
it('rejects incompatible managed source requests before subscribing',()=>{
 const surface=document.createElement('section'),root=document.createElement('main');
 surface.append(root);document.body.append(surface);
 const subscribe=vi.fn();
 expect(()=>mountOverlaySource({root,surface,view:'chat',sourceSearch:'?preview=1',managed:{subscribe}})).toThrow();
 expect(subscribe).not.toHaveBeenCalled();
 expect(root.children.length).toBe(0);
});

it('routes trusted managed cues only through the owning stage and resets on Wall removal',async()=>{
 const hub=createStageCueHub(),other=createStageCueHub();
 const ctor=(h:typeof hub,v:'wall'|'chat')=>class {constructor(name:string){return h.open(v,name);}} as unknown as new(name:string)=>ChannelLike;
 const wall=setup('wall','?wallCueGroup=7&wallTriggers='+encodeURIComponent('raid -> spotlight 8s'),ctor(hub,'wall'));
 const chat=setup('chat','?chatCueGroup=7',ctor(hub,'chat'));
 const outside=setup('chat','?chatCueGroup=7',ctor(other,'chat'));
 const status:SharedPacket={type:'status',value:{platform:'twitch',channel:'garden',state:'connected',emotes:'ready',badges:'ready',error:null}};
 try{
  for(const source of [wall,chat,outside])source.send(status);
  expect(chat.root.dataset.cueTransport).toBe('stage');
  const raid=sampleSocialSignal(0,'raid');
  wall.send({type:'signal',value:{...raid,source:{...raid.source,channelName:'garden',origin:'live'}}});
  await Promise.resolve();
  expect(wall.root.dataset.triggerEffect).toBe('spotlight');
  expect(chat.root.dataset.triggerEffect).toBe('spotlight');
  expect(outside.root.dataset.triggerEffect).toBeUndefined();
  wall.mount.dispose();await Promise.resolve();
  expect(chat.root.dataset.triggerEffect).toBeUndefined();
 }finally{wall.mount.dispose();chat.mount.dispose();outside.mount.dispose();hub.dispose();other.dispose();}
});

it('buffers live wall emotes, cancels moderated bursts by source and leaves chat immediate',async()=>{
 vi.useFakeTimers();
 try{
  const wall=setup('wall','?motion=still'),chat=setup('chat','?font=20');
  const send=(id:string,user:string,sourceId:string)=>{
   const base=sampleMessage(0);
   const packet:SharedPacket={type:'event',value:{type:'message',message:{...base,id,sourceId,user:{...base.user,id:user,username:user}}}};
   wall.send(packet);chat.send(packet);
  };
  send('spam-a','spam','twitch:garden');send('spam-b','spam','twitch:garden');send('ok','spam','kick:garden');
  await vi.advanceTimersByTimeAsync(50);
  expect(chat.root.querySelectorAll('.overlay-chat-message')).toHaveLength(3);
  expect(wall.root.querySelector('[data-wall-item]')).toBeNull();
  await vi.advanceTimersByTimeAsync(650);
  wall.send({type:'event',value:{type:'user-clear',sourceId:'twitch:garden',userId:'spam'}});
  await vi.advanceTimersByTimeAsync(350);
  expect(wall.root.querySelector('[data-wall-item]')).toBeTruthy();
  expect(wall.root.querySelector('[data-wall-item^="spam-"]')).toBeNull();
  expect(wall.root.querySelector('[data-wall-item^="ok:emote:"]')).toBeTruthy();
  wall.send({type:'event',value:{type:'delete',messageId:'ok'}});
  expect(wall.root.querySelector('[data-wall-item]')).toBeNull();
 }finally{for(const mount of mounts.splice(0))mount.dispose();vi.useRealTimers();}
});
