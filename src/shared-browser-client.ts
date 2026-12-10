import type {LiveTopic} from './live-topics';
import type {ViewerSource} from './channel-choice';
import type {SharedPacket} from './shared-browser-transport';
import {readBrowserYouTubeApiKey} from './youtube-browser-key';
export type TwitchPortAuthorization={clientId:string;accessToken:string;isCurrent:()=>boolean;onRevoked:()=>void};
type WorkerLike={port:{postMessage(value:unknown):void;close():void;start():void;onmessage:((event:MessageEvent<unknown>)=>void)|null;onmessageerror:((event:MessageEvent<unknown>)=>void)|null};onerror:((event:ErrorEvent)=>void)|null};
/** A broken/unavailable worker must never make a public chat source unusable. */
export function connectSharedBrowserClient(source:ViewerSource,receive:(packet:SharedPacket)=>void,create:()=>WorkerLike,fallback:()=>{dispose():void},youtubeApiKey?:string,twitch?:TwitchPortAuthorization,recentChat=false,topics?:readonly LiveTopic[]){
 let worker:WorkerLike|undefined, direct:{dispose():void}|undefined;
 let disposed=false,failed=false,ready=false,awaiting=false;
 let deadline:ReturnType<typeof setTimeout>|undefined,heartbeat:ReturnType<typeof setInterval>|undefined;
 const detach=()=>{
  clearTimeout(deadline);clearInterval(heartbeat);
  if(!worker)return;
  const old=worker;worker=undefined;
  old.onerror=null;old.port.onmessage=null;old.port.onmessageerror=null;
  try{old.port.postMessage({type:(youtubeApiKey&&readBrowserYouTubeApiKey()!==youtubeApiKey||twitch&&!twitch.isCurrent())?'revoke':'dispose'});}catch{}
  old.port.close();
 };
 const fail=()=>{
  if(disposed||failed)return;
  failed=true;detach();
  if(ready)receive({type:'status',value:{...source,state:'reconnecting',emotes:'idle',badges:'idle',error:null}});
  direct=fallback();
 };
 try{
  worker=create();
  worker.onerror=fail;worker.port.onmessageerror=fail;
  worker.port.onmessage=({data})=>{
   if(disposed||failed||!data||typeof data!=='object')return;
   const msg=data as {type?:unknown;packet?:SharedPacket};
   if(msg.type==='ready'){
    if(ready)return;
    ready=true;clearTimeout(deadline);
    heartbeat=setInterval(()=>{
     if(youtubeApiKey&&readBrowserYouTubeApiKey()!==youtubeApiKey||twitch&&!twitch.isCurrent()){fail();return;}
     if(awaiting){fail();return;}
     awaiting=true;try{worker?.port.postMessage({type:'renew'});}catch{fail();}
    },60_000);
   }else if(msg.type==='renewed')awaiting=false;
   else if(msg.type==='revoked'){
    failed=true;detach();receive({type:'status',value:{...source,state:'error',emotes:'idle',badges:'idle',error:twitch?'Twitch authorization ended.':'YouTube key changed. Reconnect with your current key.'}});
    if(twitch)twitch.onRevoked();
   }else if(msg.type==='expired'||msg.type==='error')fail();
   else if(msg.type==='packet'&&msg.packet)receive(msg.packet);
  };
  deadline=setTimeout(fail,15_000);
  worker.port.start();worker.port.postMessage({type:'subscribe',source,...(topics?{topics}:{}),...(recentChat===true&&!twitch&&!youtubeApiKey&&source.platform!=='youtube'?{recentChat:true}:{}),...(youtubeApiKey?{youtubeApiKey}:{}),...(twitch?{twitchAuthorization:{clientId:twitch.clientId,accessToken:twitch.accessToken}}:{})});
 }catch{fail();}
 return {dispose(){if(disposed)return;disposed=true;detach();direct?.dispose();}};
}
