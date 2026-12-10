import {expect,it,vi} from 'vitest';
import {createStageCueHub} from '../src/stage-cues';
import {createChoreographyBus} from '../src/choreography';
import type {CueView} from '../src/choreography';
import type {ChannelLike} from '../src/bridge';
const scope={group:7,profile:'',rooms:['twitch:garden']};
const cue={effect:'confetti' as const,key:'!hype',label:'!hype',durationMs:6000};
it('scopes cues to one stage, retains priority, and cancels followers when authority leaves',async()=>{
 vi.useFakeTimers({toFake:['Date','setTimeout','clearTimeout']});vi.setSystemTime(10000);
 const hub=createStageCueHub(),other=createStageCueHub();
 const seen:unknown[]=[],foreign:unknown[]=[];
 const ctor=(h:typeof hub,v:CueView)=>class {constructor(name:string){return h.open(v,name);}} as unknown as new(name:string)=>ChannelLike;
 const wall=createChoreographyBus({...scope,view:'wall'},()=>{},ctor(hub,'wall'),Date.now,true);
 const chat=createChoreographyBus({...scope,view:'chat'},c=>seen.push(c),ctor(hub,'chat'),Date.now,true);
 const outsider=createChoreographyBus({...scope,view:'chat'},c=>foreign.push(c),ctor(other,'chat'),Date.now,true);
 try{
  expect(wall.publish('twitch:garden','command:1','command',cue)).toBe(true);await Promise.resolve();
  expect(seen.at(-1)).toMatchObject({key:'!hype',kind:'command'});
  expect(foreign).toEqual([]);
  wall.publish('twitch:garden','event:raid','event',{...cue,key:'raid',priority:3});await Promise.resolve();
  expect(seen.at(-1)).toMatchObject({key:'raid',priority:3});
  vi.advanceTimersByTime(300);
  wall.publish('twitch:garden','command:2','command',cue);await Promise.resolve();
  expect(seen.at(-1)).toMatchObject({key:'raid'});
  hub.remove('wall');await Promise.resolve();expect(seen.at(-1)).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
 }finally{wall.dispose();chat.dispose();outsider.dispose();hub.dispose();other.dispose();vi.useRealTimers();}
});
it('does not replay queued cues into a removed or newly mounted layer and refuses follower publication',async()=>{
 const hub=createStageCueHub(),seen:unknown[]=[];
 const name='overlay-kit-cue-v1:[7,""]';
 const wall=hub.open('wall',name),chat=hub.open('chat',name);
 chat.onmessage=e=>seen.push(e.data);
 chat.postMessage({type:'cue'});await Promise.resolve();expect(seen).toEqual([]);
 wall.postMessage({type:'cue'});hub.remove('chat');
 const replacement=hub.open('chat',name);replacement.onmessage=e=>seen.push(e.data);
 await Promise.resolve();expect(seen).toEqual([]);
 wall.postMessage({type:'cue'});await Promise.resolve();expect(seen).toEqual([{type:'cue'}]);
 hub.dispose();wall.postMessage({type:'cue'});await Promise.resolve();expect(seen).toHaveLength(1);
});
