import {WebSocket} from 'ws';

export const RELAY_MAX_BUFFERED_BYTES=1024*1024;

/** Fail closed before admitting the next complete UTF-8 packet. Never drop
 * individual ordered packets and leave a consumer apparently connected. */
export function sendRelayPacket(ws:WebSocket,packet:string,budget=RELAY_MAX_BUFFERED_BYTES):boolean {
 if(ws.readyState!==WebSocket.OPEN)return false;
 if(ws.bufferedAmount+Buffer.byteLength(packet)>budget){
  ws.terminate();
  return false;
 }
 ws.send(packet);
 return true;
}
