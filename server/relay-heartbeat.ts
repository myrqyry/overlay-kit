import {WebSocket} from 'ws';
import {sendRelayPacket} from './relay-send';
import {RELAY_HEARTBEAT_INTERVAL_MS,RELAY_HEARTBEAT_VERSION} from '../src/relay-heartbeat';

const packet=JSON.stringify({type:'heartbeat',version:RELAY_HEARTBEAT_VERSION});

/** Browser receives app-level liveness while ws verifies native pong replies.
 * Read-only application traffic stays read-only. Every socket owns its timer. */
export function startRelayHeartbeat(ws:WebSocket,intervalMs=RELAY_HEARTBEAT_INTERVAL_MS):void {
  let awaitingPong=false;
  const onPong=()=>{awaitingPong=false;};
  const cleanup=()=>{
    clearInterval(timer);
    ws.off('pong',onPong);
  };
  const tick=()=>{
    if(ws.readyState!==WebSocket.OPEN){cleanup();return;}
    if(awaitingPong){cleanup();ws.terminate();return;}
    if(!sendRelayPacket(ws,packet)){cleanup();return;}
    awaitingPong=true;
    ws.ping();
  };
  const timer=setInterval(tick,intervalMs);
  timer.unref();
  ws.on('pong',onPong);
  ws.once('close',cleanup);
  ws.on('error',()=>{cleanup();ws.terminate();});
  tick();
}
