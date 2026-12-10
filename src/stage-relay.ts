import type {SharedPacket} from './shared-browser-transport';
import {createLiveReplayBuffer} from '../server/live-replay';
import {createBroadcastStateCache} from '../server/broadcast-state';
import type {WireLiveStatus} from './live-client';
type Handle={dispose():void};
type Receive=(packet:SharedPacket)=>void;
type Session={receivers:Set<Receive>;handle?:Handle;status?:WireLiveStatus;replay:ReturnType<typeof createLiveReplayBuffer>;widgets:ReturnType<typeof createBroadcastStateCache>};
/** One local relay connection per stage, with the relay's existing bounded,
 * moderation-aware replay and current widget projection. Never cache alerts. */
export function createStageRelay(open:(receive:Receive)=>Handle,options:{replayChat?:boolean}={}){
 let active:Session|undefined,disposed=false;
 function close(session:Session){if(active===session)active=undefined;session.receivers.clear();session.handle?.dispose();}
 function deliver(receive:Receive,packet:SharedPacket){
  try{receive(packet);}catch(error){console.warn('Stage layer packet delivery failed',error);}
 }
 return {
  subscribe(receive:Receive):Handle{
   if(disposed)throw Error('Stage relay disposed');
   const existing=active,session=existing??{receivers:new Set<Receive>(),replay:createLiveReplayBuffer(50),widgets:createBroadcastStateCache()};
   active=session;
   // Each subscription has independent ownership, even for the same callback.
   const listener:Receive=packet=>deliver(receive,packet);
   session.receivers.add(listener);
   const handle={dispose(){session.receivers.delete(listener);if(active===session&&!session.receivers.size)close(session);}};
   if(existing){
    if(session.status)listener({type:'status',value:{...session.status,widgetSnapshot:true}});
    for(const value of session.widgets.snapshot())listener({type:'signal',value});
    for(const value of session.replay.snapshot())listener({type:'event',value:{...value,replay:true}});
   }else{
    try{
     const connection=open(packet=>{
      if(active!==session)return;
      if(packet.type==='status'){
       session.status=packet.value;
       if(packet.value.widgetSnapshot){session.replay.apply({type:'clear'});session.widgets=createBroadcastStateCache();}
       if(packet.value.state==='reconnecting'||packet.value.state==='disconnected'||packet.value.state==='error'||packet.value.state==='idle')session.replay.apply({type:'clear'});
       session.widgets.retainStatusSources(packet.value.sources??[packet.value]);
      }else if(packet.type==='signal')session.widgets.receive(packet.value);
      else if(options.replayChat!==false)session.replay.apply(packet.value);
      for(const target of [...session.receivers])if(session.receivers.has(target))target(packet);
     });
     if(active===session)session.handle=connection;else connection.dispose();
    }catch(error){handle.dispose();throw error;}
   }
   return handle;
  },
  dispose(){disposed=true;if(active)close(active);},
 };
}
export interface StageRelayOwner {subscribe(child:Window,receive:Receive):Handle|undefined}
type StageWindow=Window&{overlayKitStageRelay?:StageRelayOwner};
/** Explicit same-origin stage child only. If the owner is unavailable, keep
 * the independent local relay path. No provider or credentials cross here. */
export function subscribeParentStageRelay(receive:Receive):Handle|undefined{
 if(location.hostname!=='127.0.0.1'||window.parent===window||new URLSearchParams(location.search).get('stageRelay')!=='1')return;
 try{
  const parent=window.parent as StageWindow;
  if(parent.location.origin!==location.origin||!parent.location.pathname.endsWith('/stage.html'))return;
  return parent.overlayKitStageRelay?.subscribe(window,packet=>receive(structuredClone(packet)));
 }catch{return undefined;}
}
