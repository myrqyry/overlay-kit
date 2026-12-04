import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {connectLiveSource} from '../src/live-client';

class Socket {
 static instances:Socket[]=[];
 onopen:(()=>void)|null=null;
 onmessage:((msg:{data:string})=>void)|null=null;
 onclose:(()=>void)|null=null;
 onerror:(()=>void)|null=null;
 close=vi.fn();
 constructor(_url:string){Socket.instances.push(this);}
 packet(value:unknown){this.onmessage?.({data:JSON.stringify(value)});}
}
beforeEach(()=>{
 Socket.instances=[];vi.useFakeTimers();vi.stubGlobal('WebSocket',Socket);
 vi.spyOn(Math,'random').mockReturnValue(.5);
});
afterEach(()=>{vi.clearAllTimers();vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks();});
const heartbeat={type:'heartbeat',version:1};
it('recovers a negotiated silent relay without waiting for onclose',()=>{
 const events=vi.fn(),statuses=vi.fn();
 const connection=connectLiveSource(events,statuses,undefined,{endpoint:'/api/live',platform:'kick',channel:'garden'});
 try{
  const first=Socket.instances[0]!;first.onopen?.();first.packet(heartbeat);
  const stale=first.onmessage!;
  vi.advanceTimersByTime(45000);first.packet(heartbeat);
  vi.advanceTimersByTime(59999);expect(first.close).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);expect(first.close).toHaveBeenCalledOnce();
  expect(statuses).toHaveBeenLastCalledWith(expect.objectContaining({state:'reconnecting',channel:'garden'}));
  stale({data:JSON.stringify({type:'event',event:{type:'clear'}})});
  expect(events).not.toHaveBeenCalled();
  vi.advanceTimersByTime(500);expect(Socket.instances).toHaveLength(2);
 }finally{connection.dispose();}
 expect(vi.getTimerCount()).toBe(0);
});
it('keeps a legacy quiet relay connected, and cancels retry on disposal',()=>{
 const connection=connectLiveSource(()=>{});
 const first=Socket.instances[0]!;first.onopen?.();
 first.packet({type:'status',status:{state:'idle',channel:null,emotes:'idle',badges:'idle',error:null}});
 vi.advanceTimersByTime(300000);expect(first.close).not.toHaveBeenCalled();
 first.onclose?.();connection.dispose();
 vi.advanceTimersByTime(60000);expect(Socket.instances).toHaveLength(1);expect(vi.getTimerCount()).toBe(0);
});
it('times out a stalled handshake and ignores callbacks from retired sockets',()=>{
 const connection=connectLiveSource(()=>{});
 try{
  const first=Socket.instances[0]!,late=first.onopen!;
  vi.advanceTimersByTime(30000);
  expect(first.close).toHaveBeenCalledOnce();
  late();vi.advanceTimersByTime(500);
  expect(Socket.instances).toHaveLength(2);
 }finally{connection.dispose();}
 expect(vi.getTimerCount()).toBe(0);
});
it('reports local recovery without replaying the last snapshot marker',()=>{
 const statuses=vi.fn();
 const connection=connectLiveSource(()=>{},statuses);
 try{
  const socket=Socket.instances[0]!;socket.onopen?.();
  const source={platform:'twitch',channel:'garden',state:'connected',emotes:'ready',badges:'ready',error:null};
  socket.packet({type:'status',status:{...source,sources:[source],widgetSnapshot:true}});
  socket.packet(heartbeat);
  vi.advanceTimersByTime(60000);
  const recovering=statuses.mock.lastCall?.[0];
  expect(recovering).toMatchObject({channel:'garden',state:'reconnecting',sources:[{channel:'garden',state:'reconnecting'}]});
  expect(recovering).not.toHaveProperty('widgetSnapshot');
 }finally{connection.dispose();}
});
it('increases the jittered delay after repeated unsuccessful handshakes',()=>{
 const connection=connectLiveSource(()=>{});
 try{
  Socket.instances[0]!.onclose?.();vi.advanceTimersByTime(249);expect(Socket.instances).toHaveLength(1);
  vi.advanceTimersByTime(1);expect(Socket.instances).toHaveLength(2);
  Socket.instances[1]!.onclose?.();vi.advanceTimersByTime(499);expect(Socket.instances).toHaveLength(2);
  vi.advanceTimersByTime(1);expect(Socket.instances).toHaveLength(3);
 }finally{connection.dispose();}
});
