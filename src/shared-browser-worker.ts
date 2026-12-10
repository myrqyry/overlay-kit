import {connectBrowserLiveSource} from './browser-direct-source';
import {createSharedBrowserTransport,type TwitchWorkerCredential} from './shared-browser-transport';
import type {ViewerSource} from './channel-choice';
import {normalizeBrowserYouTubeApiKey,fingerprintBrowserYouTubeKey,YOUTUBE_KEY_REVOCATION_CHANNEL} from './youtube-browser-key';
import {TWITCH_REVOCATION_CHANNEL} from './twitch-browser-account';
const revokedTwitch=new Map<string,number>();
const transport=createSharedBrowserTransport((source,emit,youtubeApiKey,twitch,onAuthorizationLost,needsCosmetics)=>connectBrowserLiveSource(
 value=>emit({type:'event',value}),value=>emit({type:'status',value}),value=>emit({type:'signal',value}),source,undefined,youtubeApiKey,twitch,onAuthorizationLost,needsCosmetics,
));
function revokeTwitch(fingerprint:string){
 const now=Date.now();for(const [key,until] of revokedTwitch)if(until<=now)revokedTwitch.delete(key);
 revokedTwitch.set(fingerprint,now+600000);if(revokedTwitch.size>128)revokedTwitch.delete(revokedTwitch.keys().next().value!);
 transport.revokeTwitchCredential(fingerprint);
}
if(typeof BroadcastChannel!=='undefined'){
 const twitchRevocations=new BroadcastChannel(TWITCH_REVOCATION_CHANNEL);
 twitchRevocations.onmessage=({data})=>{
  if(data?.type==='revoke'&&typeof data.fingerprint==='string'&&/^[a-f0-9]{64}$/.test(data.fingerprint))revokeTwitch(data.fingerprint);
 };
 const revocations=new BroadcastChannel(YOUTUBE_KEY_REVOCATION_CHANNEL);
 revocations.onmessage=({data})=>{
  if(data?.type==='revoke'&&typeof data.fingerprint==='string'&&/^[a-f0-9]{64}$/.test(data.fingerprint))transport.revokeYouTubeCredential(data.fingerprint);
 };
}
const scope=globalThis as unknown as {onconnect:((event:MessageEvent)=>void)|null};
scope.onconnect=event=>{
 const port=event.ports[0];if(!port)return;
 let subscription:ReturnType<typeof transport.subscribe>|undefined,closed=false,subscribing=false,fingerprint:string|undefined,credentialKind:'youtube'|'twitch'|undefined;
 const deadline=setTimeout(()=>close(),15_000);
 const close=()=>{
  if(closed)return;closed=true;clearTimeout(deadline);subscription?.dispose();
  port.onmessage=null;port.onmessageerror=null;port.close();
 };
 port.onmessageerror=close;
 port.onmessage=async({data})=>{
  if(closed||!data||typeof data!=='object')return;
  if(data.type==='dispose'||data.type==='revoke'){if(data.type==='revoke'&&fingerprint){if(credentialKind==='twitch')revokeTwitch(fingerprint);else if(credentialKind==='youtube')transport.revokeYouTubeCredential(fingerprint);}close();return;}
  if(data.type==='renew'&&subscription){subscription.renew();port.postMessage({type:'renewed'});return;}
  if(data.type!=='subscribe'||subscription||subscribing)return;
  subscribing=true;
  try{
   const source=data.source as ViewerSource;
   const apiKey=source.platform==='youtube'?normalizeBrowserYouTubeApiKey(data.youtubeApiKey):undefined;
   if(source.platform==='youtube'&&!apiKey)throw Error('Missing browser key');
   if(source.platform!=='youtube'&&data.youtubeApiKey!==undefined)throw Error('Unexpected browser key');
   let twitch:TwitchWorkerCredential|undefined;
   if(data.twitchAuthorization!==undefined){
    const auth=data.twitchAuthorization;
    const configuredClient=import.meta.env.VITE_TWITCH_PUBLIC_CLIENT_ID?.trim();
    if(import.meta.env.VITE_OVERLAY_BROWSER_ONLY!=='1'||source.platform!=='twitch'||!configuredClient||!auth||auth.clientId!==configuredClient||typeof auth.clientId!=='string'||typeof auth.accessToken!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(auth.clientId)||! /^[A-Za-z0-9_-]{1,512}$/.test(auth.accessToken))throw Error('Invalid Twitch authorization');
    // Compute the identifier inside the worker; never trust a caller-supplied digest.
    fingerprint=await fingerprintBrowserYouTubeKey(auth.accessToken);
    if((revokedTwitch.get(fingerprint)??0)>Date.now())throw Error('Twitch authorization revoked');
    credentialKind='twitch';twitch={clientId:auth.clientId,accessToken:auth.accessToken,fingerprint};
   }else if(apiKey){fingerprint=await fingerprintBrowserYouTubeKey(apiKey);credentialKind='youtube';}
   if(closed)return;
   clearTimeout(deadline);
   subscription=transport.subscribe(source,packet=>port.postMessage({type:'packet',packet}),()=>{
    try{port.postMessage({type:'expired'});}finally{close();}
   },twitch??(apiKey&&fingerprint?{apiKey,fingerprint}:undefined),()=>{
    try{port.postMessage({type:'revoked'});}finally{close();}
   },data.recentChat===true,data.topics);
   if(closed){subscription.dispose();return;}
   port.postMessage({type:'ready'});
  }catch{if(!closed)try{port.postMessage({type:'error'});}finally{close();}}
 };
 port.start();
};
