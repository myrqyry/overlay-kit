import {loadKickEmoteCatalog} from './kick-emote-catalog';
import {loadBrowserKickRoles} from './kick-role-runtime';
import {readBrowserYouTubeApiKey} from './youtube-browser-key';
import {createBrowserChatSource,supportsBrowserPublicChat,connectBrowserTwitchBroadcaster} from '@myrqyry/chatbus/browser';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {createLiveMixer,type LiveSource} from '../server/live-hub';
import {createUserCosmeticsResolver} from '../server/cosmetics';
import {createTwitchBadgeCatalog} from '../server/twitch-badges';
import {fetchTwitchUserAvatar,fetchKickUserAvatar,createKickBadgeCatalog} from '@myrqyry/chatbus';
import {loadTwitchSourcePortrait} from '../server/twitch-source-identity';
import type {ViewerSource} from './channel-choice';
import type {OverlayLiveEvent} from './live';

import type {TwitchWorkerCredential} from './shared-browser-transport';
import type {WireLiveStatus} from './live-client';
export function connectBrowserLiveSource(
 onEvent:(event:OverlayLiveEvent)=>void,
 onStatus:((status:WireLiveStatus)=>void)|undefined,
 onSignal:((signal:SocialSignalV1)=>void)|undefined,
 selection:ViewerSource,
 source?:LiveSource,
 youtubeApiKeyOverride?:string,
 twitch?:TwitchWorkerCredential,
 onAuthorizationLost?:()=>void,
 needsCosmetics:()=>boolean=()=>true,
){
 const youtubeApiKey=selection.platform==='youtube'?(youtubeApiKeyOverride??readBrowserYouTubeApiKey()):undefined;
 if(selection.platform==='youtube'&&!source&&!youtubeApiKey){
  onStatus?.({platform:'youtube',channel:selection.channel,state:'error',emotes:'idle',badges:'idle',error:'YouTube needs your restricted Data API key. Open Accounts or youtube-setup.html in this browser.'});
  return {dispose(){}};
 }
 let disposed=false;
 const browser=createBrowserChatSource({youtubeApiKey});
 const base:LiveSource={connect:browser.connect,emotes:(channel,platform)=>platform==='kick'?loadKickEmoteCatalog(channel):browser.emotes(channel,platform)};
 const authenticated:LiveSource|undefined=twitch?{
  emotes:base.emotes,
  connect(input){
   return connectBrowserTwitchBroadcaster({channel:input.channel,clientId:twitch.clientId,accessToken:twitch.accessToken,
    getEmotes:input.getEmotes,onEvent:input.onEvent,onStateChange:input.onStateChange,onError:input.onError,
    onAuthorizationLost,
    onSubscriptionStateChange:change=>input.onEventSubHealth?.({reason:change.reason,active:change.subscriptions.filter(sub=>sub.status==='enabled').map(sub=>sub.type)})});
  },
 }:undefined;
 const mixer=createLiveMixer(source??authenticated??base,packet=>{
  if(disposed)return;
  if(packet.type==='event')onEvent(packet.event);
  else if(packet.type==='signal')onSignal?.(packet.signal);
  else {
   const status=packet.status;
   onStatus?.({...status,platform:status.platform??undefined,sources:'sources' in status?(status as import('../server/live-hub').LiveMixerStatus).sources.map(item=>({...item,platform:item.platform??undefined})):undefined});
  }
 },source?()=>createTwitchBadgeCatalog(async()=>[]):createTwitchBadgeCatalog,
 source?undefined:createUserCosmeticsResolver,source?()=>createKickBadgeCatalog(async()=>({})):()=>createKickBadgeCatalog(undefined,loadBrowserKickRoles),
 source?undefined:loadTwitchSourcePortrait,source?undefined:fetchKickUserAvatar,source?undefined:fetchTwitchUserAvatar,needsCosmetics);
 const dispose=()=>{if(disposed)return;disposed=true;mixer.close();};
 if(selection.platform!=='youtube'&&!supportsBrowserPublicChat(selection.platform)){
  onStatus?.({platform:selection.platform,channel:selection.channel,state:'error',emotes:'idle',badges:'idle',error:'This provider requires a local relay'});
  return {dispose};
 }
 try{mixer.addSource(selection.channel,selection.platform);}
 catch(error){
  onStatus?.({platform:selection.platform,channel:selection.channel,state:'error',emotes:'degraded',badges:'idle',error:error instanceof Error?error.message:'Browser connection failed'});
 }
 return {dispose};
}
