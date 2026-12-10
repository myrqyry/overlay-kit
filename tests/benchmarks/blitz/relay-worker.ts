/** Read-only client for the existing loopback relay. The supervised OBS source
 * receives only bounded escaped snapshots over its inherited private socket. */
import {writeSync} from 'node:fs';
import {WebSocket} from 'ws';
import {parseNativePresentation} from './native-presentation';
import {createArtworkCache} from './native-artwork';
import {createNativeEventAdapter} from './event-adapter';
import {decodeRelayPacket,parseRelayScopes,parseNativeSafety,MAX_RELAY_PACKET} from './native-relay';
import {RELAY_HANDSHAKE_TIMEOUT_MS,RELAY_HEARTBEAT_TIMEOUT_MS} from '../../../src/relay-heartbeat';
const port=Number(process.argv[2]);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid relay port');
const scopes=parseRelayScopes(process.argv[3]??'');
const safety=parseNativeSafety(process.argv[6]);
const rolling=process.argv[7]==='rolling';
const origin='http://127.0.0.1:'+port;
let seq=0n;
function writeAll(bytes:Buffer){
 for(let offset=0;offset<bytes.length;){
  const n=writeSync(1,bytes,offset,bytes.length-offset);if(n<=0)throw Error('closed native socket');offset+=n;
 }
}
function send(status:number,html=''){
 const bytes=Buffer.from(html);
 if(bytes.length>65536)throw Error('Oversized native snapshot');
 const header=Buffer.alloc(24);
 header.writeBigUInt64LE(++seq);header.writeUInt32LE(0x425a4931,8);
 header.writeUInt32LE(bytes.length,12);header.writeUInt32LE(status,16);
 try{writeAll(header);writeAll(bytes);}catch{process.exit(1);}
}
const cache=process.argv[4]==='png'?createArtworkCache(()=>adapter.refresh()):undefined;
const adapter=createNativeEventAdapter(scopes,snapshot=>send(snapshot.fence?5:snapshot.ordinary?4:0,snapshot.html),cache?.get,parseNativePresentation(process.argv[5]),rolling);
let current:WebSocket|undefined,retry:ReturnType<typeof setTimeout>|undefined,watchdog:ReturnType<typeof setTimeout>|undefined;
let closed=false,attempts=0;
function clearWatchdog(){clearTimeout(watchdog);watchdog=undefined;}
function arm(socket:WebSocket,ms:number){clearWatchdog();watchdog=setTimeout(()=>retire(socket),ms);}
function retire(socket:WebSocket){
 if(current!==socket||closed)return;
 current=undefined;clearWatchdog();socket.terminate();
 // Invalidate immediately, even if the prior snapshot was already empty.
 send(1);adapter.open();
 retry=setTimeout(open,Math.min(5000,250*2**Math.min(attempts++,5)));
}
function open(){
 if(closed)return;
 const apply=adapter.open();
 const socket=new WebSocket(origin.replace('http:','ws:')+'/live',{origin,maxPayload:MAX_RELAY_PACKET,followRedirects:false,perMessageDeflate:false});
 current=socket;arm(socket,RELAY_HANDSHAKE_TIMEOUT_MS);
 socket.on('message',(raw,binary)=>{
  if(current!==socket||closed)return;
  try{
   if(binary)throw Error('Binary relay packet');
   const result=decodeRelayPacket(String(raw),safety);
   if(result.kind==='heartbeat'){attempts=0;arm(socket,RELAY_HEARTBEAT_TIMEOUT_MS);send(3);}
   else if(result.kind==='event')apply(result.event);
  }catch{retire(socket);}
 });
 socket.on('error',()=>retire(socket));socket.on('close',()=>retire(socket));
}
function dispose(){
 if(closed)return;closed=true;clearTimeout(retry);clearWatchdog();clearInterval(liveness);
 current?.terminate();current=undefined;cache?.dispose();process.exit(0);
}
// The parent holds the other socket end. EOF cancels the relay even when quiet.
process.stdin.on('end',dispose);process.stdin.on('error',dispose);process.stdin.resume();
const liveness=setInterval(()=>send(2),1000);
send(1);open();
