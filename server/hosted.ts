import {parseLiveTopics,eventTopic,signalTopic,acceptsTopic,type LiveTopic} from '../src/live-topics';
import {startRelayHeartbeat} from './relay-heartbeat';
import {sendRelayPacket} from './relay-send';
import {createKickBadgeCatalog,type KickBadgeCatalog} from '@myrqyry/chatbus';
import {loadTwitchSourcePortrait} from '../src/shared/twitch-source-identity';
/** Bounded per-channel Chatbus WebSocket rooms for hosted Overlay Kit.
 * Each channel is owned by its listeners, not a mutable global channel.
 * No unauthenticated control packets; switching channels means connecting
 * a different stream, not redirecting somebody else's existing stream.
 */
import {createServer} from 'node:http';
import type {IncomingMessage} from 'node:http';
import {WebSocketServer,WebSocket} from 'ws';
import {chatbusLiveSource,createLiveMixer,type LiveSource,type ServerPacket} from './hub';
import {normalizeHostedChannel,normalizeHostedPlatform,hostedPlatforms} from './hosted-channel';
export {normalizeHostedChannel,normalizeHostedPlatform} from './hosted-channel';
import type {LivePlatform} from '../src/live-platform';
import {createTwitchBadgeCatalog,type TwitchBadgeCatalog} from '../src/shared/twitch-badges';
import {fetchKickUserAvatar,fetchTwitchUserAvatar} from '@myrqyry/chatbus';
import {createUserCosmeticsResolver,type CosmeticResolver} from '../src/shared/cosmetics';

type Cosmetics=Pick<CosmeticResolver,'resolve'> & Partial<Pick<CosmeticResolver,'close'>>;
export interface HostedLiveOptions {
  platform?:LivePlatform;
  channel?:string;
  source?:LiveSource;
  /** Optional shared Chatbus catalog factory for isolated hosts/tests. */
  kickBadgeCatalog?:()=>KickBadgeCatalog;
  badgeCatalog?:()=>TwitchBadgeCatalog;
  cosmetics?:()=>Cosmetics;
  maxClients?:number;
  maxRooms?:number;
}
function sameOrigin(req:IncomingMessage):boolean {
 const origin=req.headers.origin;
 const host=req.headers.host;
 if(typeof origin!=='string'||typeof host!=='string')return false;
 try{
  const address=new URL(origin);
  const loopback=host.startsWith('127.0.0.1:')||host.startsWith('localhost:');
  return address.host===host &&
    (address.protocol==='https:'||(loopback&&address.protocol==='http:'));
 }catch{return false;}
}
interface Room {
  hub:ReturnType<typeof createLiveMixer>;
  sockets:Set<WebSocket>;
}
export function createHostedLiveServer(options:HostedLiveOptions={}) {
 const platforms=hostedPlatforms();
 const requestedDefault=normalizeHostedPlatform(options.platform)??'twitch';
 const defaultPlatform=platforms.includes(requestedDefault)?requestedDefault:'twitch';
 const defaultChannel=normalizeHostedChannel(options.channel,defaultPlatform);
 const rooms=new Map<string,Room>();
 const socketTopics=new WeakMap<WebSocket,readonly LiveTopic[]>();
 const wss=new WebSocketServer({noServer:true,maxPayload:1024,clientTracking:false});
 const http=createServer((_req,res)=>{
   res.writeHead(426,{'content-type':'application/json','cache-control':'no-store'});
   res.end(JSON.stringify({error:'WebSocket required'}));
 });
 const reject=(socket:import('node:stream').Duplex)=>{
   socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
   socket.destroy();
 };
 const totalClients=()=>[...rooms.values()].reduce((count,room)=>count+room.sockets.size,0);
 const roomKey=(platform:LivePlatform,channel:string)=>platform+':'+channel;
 const getRoom=(platform:LivePlatform,channel:string):Room=>{
   const key=roomKey(platform,channel);
   const existing=rooms.get(key);
   if(existing)return existing;
   const sockets=new Set<WebSocket>();
   const emit=(packet:ServerPacket)=>{
     const topic=packet.type==='event'?eventTopic(packet.event):packet.type==='signal'?signalTopic(packet.signal):null;
     let bytes:string|undefined;
     for(const socket of sockets){
       if(!topic||acceptsTopic(socketTopics.get(socket),topic))sendRelayPacket(socket,bytes??=JSON.stringify(packet));
     }
   };
   const hub=createLiveMixer(
     options.source??chatbusLiveSource,
     emit,
     options.badgeCatalog??createTwitchBadgeCatalog,
     options.cosmetics??createUserCosmeticsResolver,
     options.kickBadgeCatalog??(()=>createKickBadgeCatalog(undefined,options.source?null:undefined)),
     loadTwitchSourcePortrait,fetchKickUserAvatar,fetchTwitchUserAvatar,
     ()=>[...sockets].some(ws=>ws.readyState===WebSocket.OPEN&&acceptsTopic(socketTopics.get(ws),'cosmetics')),
   );
   const room={hub,sockets};
   rooms.set(key,room);
   return room;
 };
 const accept=(ws:WebSocket,platform:LivePlatform,channel:string)=>{
   const key=roomKey(platform,channel);
   const room=getRoom(platform,channel);
   room.sockets.add(ws);
   const first=room.sockets.size===1;
   ws.on('error',()=>ws.terminate());
   ws.on('message',()=>ws.close(1008,'Read-only stream'));
   ws.on('close',()=>{
     room.sockets.delete(ws);
     if(room.sockets.size===0&&rooms.get(key)===room){
       rooms.delete(key);
       room.hub.close();
     }
   });
   if(first){
     setImmediate(()=>{
       if(rooms.get(key)!==room||![...room.sockets].some(socket=>socket.readyState===WebSocket.OPEN))return;
       try{room.hub.connect(channel,platform);}
       catch{for(const socket of room.sockets)socket.close(1011,'Chatbus could not start');}
     });
   }
   if(!sendRelayPacket(ws,JSON.stringify({type:'status',status:room.hub.status()})))return;
   startRelayHeartbeat(ws);
 };
 http.on('upgrade',(req,socket,head)=>{
   let pathname='',channel:string|null=null,platform:LivePlatform|null=null,topics:readonly LiveTopic[]|null=null;
   try {
     const url=new URL(req.url??'/', 'http://localhost');
     pathname=url.pathname;
     topics=url.searchParams.getAll('topics').length>1?null:parseLiveTopics(url.searchParams.get('topics'));
     platform=url.searchParams.has('platform')
       ? normalizeHostedPlatform(url.searchParams.get('platform'))
       : defaultPlatform;
     channel=platform && url.searchParams.has('channel')
       ? normalizeHostedChannel(url.searchParams.get('channel'),platform)
       : defaultChannel;
   }catch{}
   const key=platform&&channel?roomKey(platform,channel):null;
   if(!topics||pathname!=='/api/live'||!sameOrigin(req)||!platform||!platforms.includes(platform)||!channel||
      totalClients()>=(options.maxClients??12)||
      (key&&!rooms.has(key)&&rooms.size>=(options.maxRooms??3))){
     reject(socket);return;
   }
   wss.handleUpgrade(req,socket,head,ws=>{socketTopics.set(ws,topics!);accept(ws,platform!,channel!);});
 });
 http.on('close',()=>{
   for(const room of rooms.values()){
     for(const socket of room.sockets)socket.terminate();
     room.sockets.clear();
     room.hub.close();
   }
   rooms.clear();wss.close();
 });
 return http;
}
