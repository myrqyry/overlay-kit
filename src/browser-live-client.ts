import {browserPublicPlatforms,supportsBrowserPublicChat} from '@myrqyry/chatbus/browser';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {getLiveCapability,connectLiveSource,type LiveCapability,type WireLiveStatus} from './live-client';
import type {ViewerSource,ViewerPlatform} from './channel-choice';
import type {OverlayLiveEvent} from './live';
import {connectBrowserLiveSource} from './browser-direct-source';
import {connectSharedBrowserClient} from './shared-browser-client';
import {createSharedBrowserWorker} from './shared-browser-worker-factory';
import {readBrowserYouTubeApiKey,normalizeBrowserYouTubeApiKey,readBrowserYouTubeSharing} from './youtube-browser-key';
import {browserTwitchAccount} from './twitch-browser-account';
export {connectBrowserLiveSource} from './browser-direct-source';

export interface BrowserCapability {
 mode:'browser';platform:ViewerPlatform;platforms:ViewerPlatform[];channel:null;
}
export type PreferredLiveCapability=LiveCapability|BrowserCapability;
/** Explicit static build: no same-origin API expected. Existing local and
 * hosted builds keep their original server discovery and behavior. */
export async function getPreferredLiveCapability(browserOnly=import.meta.env.VITE_OVERLAY_BROWSER_ONLY==='1'):Promise<PreferredLiveCapability|null>{
 if(import.meta.env.VITE_OVERLAY_PORTABLE==='1')return {mode:'browser',platform:'twitch',platforms:[...browserPublicPlatforms],channel:null};
 if(browserOnly)return {mode:'browser',platform:'twitch',platforms:[...browserPublicPlatforms,'youtube'],channel:null};
 return getLiveCapability();
}
/** Preserve the local authenticated relay; on a hosted deployment only
 * the providers requiring a Node transport use the same-origin relay. */
export function preferredSourceTransport(capability:PreferredLiveCapability,platform:ViewerPlatform):'browser'|'relay'{
 return capability.mode==='browser'||(capability.mode==='hosted'&&supportsBrowserPublicChat(platform))?'browser':'relay';
}
/** Pages is browser-only; hosted sharing remains explicit and local
 * authenticated relay connections never enter the anonymous shared worker. */
export function shouldShareBrowserChat(capability:PreferredLiveCapability,platform:ViewerPlatform,params:URLSearchParams,workerAvailable:boolean,youtubeApiKey?:string,youtubeSharing=false):boolean{
 if(!workerAvailable||preferredSourceTransport(capability,platform)!=='browser')return false;
 if(platform==='youtube')return capability.mode==='browser'&&(params.get('sharedYouTube')==='1'||youtubeSharing&&params.get('sharedYouTube')!=='0')&&params.get('sharedChat')!=='0'&&!!normalizeBrowserYouTubeApiKey(youtubeApiKey);
 if(!supportsBrowserPublicChat(platform))return false;
 const flag=params.get('sharedChat');
 return flag==='1'||(capability.mode==='browser'&&flag!=='0');
}
export function connectPreferredSource(capability:PreferredLiveCapability,selection:ViewerSource,onEvent:(event:OverlayLiveEvent)=>void,onStatus?: (status:WireLiveStatus)=>void,onSignal?:(signal:SocialSignalV1)=>void){
 if(preferredSourceTransport(capability,selection.platform)==='browser'){
  const direct=()=>connectBrowserLiveSource(onEvent,onStatus,onSignal,selection);
  const account=capability.mode==='browser'&&selection.platform==='twitch'?browserTwitchAccount():undefined;
  const grant=account?.forChannel(selection.channel);
  const receive=(packet:import('./shared-browser-transport').SharedPacket)=>{
    if(packet.type==='event')onEvent(packet.value);
    else if(packet.type==='signal')onSignal?.(packet.value);
    else onStatus?.(packet.value);
  };
  if(grant&&typeof SharedWorker!=='undefined'&&new URLSearchParams(location.search).get('sharedChat')!=='0'){
   return connectSharedBrowserClient(selection,receive,createSharedBrowserWorker,()=>{
    const now=Date.now();
    onSignal?.({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:selection.channel,origin:'replay'},event:{type:'broadcast-state-reset',occurredAtMs:now,receivedAtMs:now}});
    return direct();
   },undefined,{clientId:grant.clientId,accessToken:grant.accessToken,isCurrent:()=>account?.forChannel(selection.channel)?.accessToken===grant.accessToken,
    onRevoked:()=>queueMicrotask(()=>account?.invalidate(grant.accessToken))});
  }
  const youtubeApiKey=selection.platform==='youtube'?readBrowserYouTubeApiKey():undefined;
  if(import.meta.env.VITE_OVERLAY_PORTABLE!=='1'&&shouldShareBrowserChat(capability,selection.platform,new URLSearchParams(location.search),typeof SharedWorker!=='undefined',youtubeApiKey,selection.platform==='youtube'&&readBrowserYouTubeSharing())){
   return connectSharedBrowserClient(selection,receive,createSharedBrowserWorker,direct,youtubeApiKey);
  }
  return direct();
 }
 return connectLiveSource(onEvent,onStatus,onSignal,{endpoint:capability.mode==='browser'?undefined:capability.websocketPath,platform:selection.platform,channel:selection.channel});
}
