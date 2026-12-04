// @vitest-environment node
import {expect,it,vi} from 'vitest';
import {WebSocket} from 'ws';
import {createLiveServer} from '../server/http';
import {createHostedLiveServer} from '../server/hosted';
import type {LiveSource} from '../server/hub';

const source:LiveSource={connect:()=>({close(){}}),emotes:async()=>({complete:true,emotes:{}})};
function inspect(address:string,path:string){
 return new Promise<void>((resolve,reject)=>{
  const ws=new WebSocket(address.replace('http:','ws:')+path,{origin:address});
  const timer=setTimeout(()=>{ws.terminate();reject(Error('No relay heartbeat'));},1500);
  ws.on('error',error=>{clearTimeout(timer);reject(error);});
  ws.on('message',data=>{
   const packet=JSON.parse(String(data));
   if(packet.type!=='heartbeat')return;
   clearTimeout(timer);
   try{expect(packet).toEqual({type:'heartbeat',version:1});}
   catch(error){ws.terminate();reject(error);return;}
   // The relay must remain read-only, even for heartbeat-capable clients.
   ws.once('close',code=>{try{expect(code).toBe(1008);resolve();}catch(error){reject(error);}});
   ws.send(JSON.stringify({type:'ping'}));
  });
 });
}
it('advertises liveness on the loopback relay without accepting client commands',async()=>{
 const server=await createLiveServer({port:0,restore:false,source});
 try{await inspect(server.address,'/live');}finally{await server.close();}
});
it('advertises liveness on hosted rooms without accepting client commands',async()=>{
 const server=createHostedLiveServer({channel:'garden',source,cosmetics:()=>({resolve:async()=>null})});
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 const address=server.address() as {port:number};
 try{await inspect('http://127.0.0.1:'+address.port,'/api/live?channel=garden');}
 finally{await new Promise<void>(resolve=>server.close(()=>resolve()));}
});

it('retains a responsive socket and terminates a peer that stops acknowledging native pings',async()=>{
 const {WebSocketServer}=await import('ws');
 const {startRelayHeartbeat}=await import('../server/relay-heartbeat');
 const wss=new WebSocketServer({host:'127.0.0.1',port:0});
 await new Promise<void>(resolve=>wss.once('listening',resolve));
 wss.on('connection',ws=>startRelayHeartbeat(ws,50));
 const port=(wss.address() as {port:number}).port;
 const alive=new WebSocket('ws://127.0.0.1:'+port);
 const dead=new WebSocket('ws://127.0.0.1:'+port,{autoPong:false});
 try{
  const code=await new Promise<number>((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Unresponsive peer not terminated')),1500);
   dead.once('close',code=>{clearTimeout(timer);resolve(code);});
  });
  expect(code).toBe(1006);
  expect(alive.readyState).toBe(WebSocket.OPEN);
  await vi.waitFor(()=>expect(wss.clients.size).toBe(1));
 }finally{
  alive.terminate();dead.terminate();
  await new Promise<void>(resolve=>wss.close(()=>resolve()));
 }
});


it('rejects an oversized next packet before writing, counting UTF-8 bytes',async()=>{
 const {sendRelayPacket}=await import('../server/relay-send');
 const {WebSocketServer}=await import('ws');
 const wss=new WebSocketServer({host:'127.0.0.1',port:0});
 await new Promise<void>(resolve=>wss.once('listening',resolve));
 const connected=new Promise<WebSocket>(resolve=>wss.once('connection',resolve));
 const port=(wss.address() as {port:number}).port;
 const client=new WebSocket('ws://127.0.0.1:'+port);
 try{
  const peer=await connected;
  await new Promise<void>((resolve,reject)=>{client.once('open',resolve);client.once('error',reject);});
  const packets:string[]=[];
  client.on('message',raw=>packets.push(String(raw)));
  const closed=new Promise<number>(resolve=>client.once('close',resolve));
  expect(sendRelayPacket(peer,'é'.repeat(70),128)).toBe(false);
  expect(await closed).toBe(1006);
  expect(packets).toEqual([]);
 }finally{
  client.terminate();
  await new Promise<void>(resolve=>wss.close(()=>resolve()));
 }
});
