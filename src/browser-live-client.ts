import {nativeScope,nativePublicOnly} from './native-chat-scope';
import {acceptsTopic,eventTopic,signalTopic,type LiveTopic} from './live-topics';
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
import {connectChatterinoSource,readChatterinoEndpoint} from './chatterino-source';
import {connectDiscoveredSource,discoverChatterino,discoveryOrigin,providerPreference,readPortableGrants} from './native-source-discovery';
export {connectBrowserLiveSource} from './browser-direct-source';

export interface BrowserCapability {
 mode:'browser';platform:ViewerPlatform;platforms:ViewerPlatform[];channel:null;nativeBridge?:string;
}
export type PreferredLiveCapability=LiveCapability|BrowserCapability;
/** Explicit static build: no same-origin API expected. Existing local and
 * hosted builds keep their original server discovery and behavior. */
export async function getPreferredLiveCapability(browserOnly=import.meta.env.VITE_OVERLAY_BROWSER_ONLY==='1'):Promise<PreferredLiveCapability|null>{
 const native=readChatterinoEndpoint(globalThis.location?.hash??'');
 if(native!==undefined)return native?{mode:'browser',platform:'twitch',platforms:['twitch','kick','youtube','tiktok'],channel:null,nativeBridge:native}:null;
 if(import.meta.env.VITE_OVERLAY_PORTABLE==='1')return {mode:'browser',platform:'twitch',platforms:[...browserPublicPlatforms,'youtube','tiktok'],channel:null};
 if(browserOnly)return {mode:'browser',platform:'twitch',platforms:[...browserPublicPlatforms,'youtube','tiktok'],channel:null};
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
 if(!workerAvailable||(capability.mode==='browser'&&capability.nativeBridge)||preferredSourceTransport(capability,platform)!=='browser')return false;
 if(platform==='youtube')return capability.mode==='browser'&&(params.get('sharedYouTube')==='1'||youtubeSharing&&params.get('sharedYouTube')!=='0')&&params.get('sharedChat')!=='0'&&!!normalizeBrowserYouTubeApiKey(youtubeApiKey);
 if(!supportsBrowserPublicChat(platform))return false;
 const flag=params.get('sharedChat');
 return flag==='1'||(capability.mode==='browser'&&flag!=='0');
}
export function connectPreferredSource(capability:PreferredLiveCapability,selection:ViewerSource,onEvent:(event:OverlayLiveEvent)=>void,onStatus?: (status:WireLiveStatus)=>void,onSignal?:(signal:SocialSignalV1)=>void,recentChat=false,sourceSearch?:string,topics?:readonly LiveTopic[]){
 const eventReceiver=onEvent,signalReceiver=onSignal;
 onEvent=event=>{if(acceptsTopic(topics,eventTopic(event)))eventReceiver(event);};
 onSignal=signal=>{if(acceptsTopic(topics,signalTopic(signal)))signalReceiver?.(signal);};
 if(capability.mode==='browser'&&capability.nativeBridge)
  return connectChatterinoSource(capability.nativeBridge,selection,onEvent,status=>onStatus?.({...status,provider:'chatterino'}),onSignal);
 const params=new URLSearchParams(sourceSearch??(import.meta.env.VITE_OVERLAY_PORTABLE==='1'?document.body.dataset.portableQuery??'':globalThis.location?.search??''));
 const preference=providerPreference(params.get('chatProvider'));
 const nativePlatform=!!nativeScope(selection);
 const portable=import.meta.env.VITE_OVERLAY_PORTABLE==='1';
 const paired=portable?readPortableGrants(params,selection):null;
 const requiresNative=capability.mode==='browser'&&(nativePublicOnly(selection)||(portable&&(selection.platform==='youtube'||selection.platform==='tiktok')));
 if(capability.mode==='browser'&&nativePlatform&&preference!=='chatbus'&&(paired||(!portable&&discoveryOrigin(globalThis.location?.origin??''))||preference==='chatterino')){
  return connectDiscoveredSource(selection,()=>paired?Promise.resolve(paired):!portable&&discoveryOrigin(globalThis.location?.origin??'')?discoverChatterino(selection):Promise.resolve(null),
   (endpoint,report)=>connectChatterinoSource(endpoint,selection,onEvent,report,onSignal),
   ()=>connectPreferredDirect(capability,selection,onEvent,onStatus,onSignal,recentChat,params,topics),onStatus,requiresNative?'chatterino':preference);
 }
 if(requiresNative){onStatus?.({platform:selection.platform,channel:selection.channel,state:'error',emotes:'idle',badges:'idle',provider:'chatterino',error:'Share this channel in Chatterino12 and select its native feed'});return {dispose(){}};}
 return connectPreferredDirect(capability,selection,onEvent,onStatus,onSignal,recentChat,params,topics);
}
function connectPreferredDirect(capability:PreferredLiveCapability,selection:ViewerSource,onEvent:(event:OverlayLiveEvent)=>void,report?: (status:WireLiveStatus)=>void,onSignal?:(signal:SocialSignalV1)=>void,recentChat=false,params=new URLSearchParams(globalThis.location?.search??''),topics?:readonly LiveTopic[]){
 const onStatus=(status:WireLiveStatus)=>report?.({...status,provider:'chatbus'});
 if(preferredSourceTransport(capability,selection.platform)==='browser'){
  const direct=()=>connectBrowserLiveSource(onEvent,onStatus,onSignal,selection,undefined,undefined,undefined,undefined,()=>acceptsTopic(topics,'cosmetics'));
  const account=capability.mode==='browser'&&selection.platform==='twitch'?browserTwitchAccount():undefined;
  const grant=account?.forChannel(selection.channel);
  const receive=(packet:import('./shared-browser-transport').SharedPacket)=>{
    if(packet.type==='event')onEvent(packet.value);
    else if(packet.type==='signal')onSignal?.(packet.value);
    else onStatus?.(packet.value);
  };
  if(grant&&typeof SharedWorker!=='undefined'&&params.get('sharedChat')!=='0'){
   return connectSharedBrowserClient(selection,receive,createSharedBrowserWorker,()=>{
    const now=Date.now();
    onSignal?.({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:selection.channel,origin:'replay'},event:{type:'broadcast-state-reset',occurredAtMs:now,receivedAtMs:now}});
    return direct();
   },undefined,{clientId:grant.clientId,accessToken:grant.accessToken,isCurrent:()=>account?.forChannel(selection.channel)?.accessToken===grant.accessToken,
    onRevoked:()=>queueMicrotask(()=>account?.invalidate(grant.accessToken))},false,topics);
  }
  const youtubeApiKey=selection.platform==='youtube'?readBrowserYouTubeApiKey():undefined;
  if(import.meta.env.VITE_OVERLAY_PORTABLE!=='1'&&shouldShareBrowserChat(capability,selection.platform,params,typeof SharedWorker!=='undefined',youtubeApiKey,selection.platform==='youtube'&&readBrowserYouTubeSharing())){
   return connectSharedBrowserClient(selection,receive,createSharedBrowserWorker,direct,youtubeApiKey,undefined,recentChat,topics);
  }
  return direct();
 }
 return connectLiveSource(onEvent,onStatus,onSignal,{endpoint:capability.mode==='browser'?undefined:capability.websocketPath,platform:selection.platform,channel:selection.channel,topics});
}
