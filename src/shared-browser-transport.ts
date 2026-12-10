import {LIVE_TOPICS,acceptsTopic,eventTopic,signalTopic,type LiveTopic} from './live-topics';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import type {ViewerSource} from './channel-choice';
import {normalizeViewerChannel} from './channel-choice';
import type {OverlayLiveEvent} from './live';
import type {WireLiveStatus,WireLiveSourceStatus} from './live-client';
import {createLiveReplayBuffer,type LiveReplayBuffer} from '../server/live-replay';
import {createBroadcastStateCache} from '../server/broadcast-state';
import {normalizeBrowserYouTubeApiKey} from './youtube-browser-key';
import {sourceConnectionState} from './broadcast-state-policy';
export type SharedPacket=
 | {type:'event';value:OverlayLiveEvent}
 | {type:'signal';value:SocialSignalV1}
 | {type:'status';value:WireLiveStatus};
type Open=(source:ViewerSource,emit:(packet:SharedPacket)=>void,youtubeApiKey?:string,twitch?:TwitchWorkerCredential,onAuthorizationLost?:()=>void,needsCosmetics?:()=>boolean)=>{dispose():void};
export const SHARED_LEASE_MS=10*60_000;
const CREDENTIAL_LEASE_MS=3*60_000;
export type TwitchWorkerCredential={clientId:string;accessToken:string;fingerprint:string};
export type YouTubeWorkerCredential={apiKey:string;fingerprint:string};
type Subscriber={topics:readonly LiveTopic[];recentChat:boolean;receive:(packet:SharedPacket)=>void;timer:ReturnType<typeof setTimeout>|undefined;dispose():void;renew():void;revoke():void};
type Session={subscribers:Set<Subscriber>;handle?:{dispose():void};status?:SharedPacket;state?:WireLiveSourceStatus['state'];widgets:ReturnType<typeof createBroadcastStateCache>;recent?:LiveReplayBuffer;recentTimer?:ReturnType<typeof setInterval>;credentialFingerprint?:string;twitchClientId?:string};
/** Own one connection per normalized channel. Chat history is opt-in,
 * anonymous, bounded and in memory only; preview traffic is never retained. Explicit credentials are isolated
 * by provider and fingerprint and exist only in memory for the live session. */
export function createSharedBrowserTransport(open:Open){
 const sessions=new Map<string,Session>();
 let count=0;
 return {
  subscribe(source:ViewerSource,receive:(packet:SharedPacket)=>void,onExpire?:()=>void,credential?:YouTubeWorkerCredential|TwitchWorkerCredential,onRevoked?:()=>void,recentChat=false,topics:readonly LiveTopic[]=LIVE_TOPICS){
   if(!Array.isArray(topics)||!topics.length||topics.length>4||!Array.from(topics).every(t=>LIVE_TOPICS.includes(t))||new Set(topics).size!==topics.length)throw Error('Invalid live topics');
   topics=[...topics] as LiveTopic[];
   const youtube=source.platform==='youtube';
   const twitch=credential&&'accessToken' in credential?credential:undefined;
   const youtubeKey=credential&&'apiKey' in credential?credential:undefined;
   if(source.platform!=='twitch'&&source.platform!=='kick'&&!youtube)throw Error('Unsupported shared provider');
   if(youtube&&(!youtubeKey||!normalizeBrowserYouTubeApiKey(youtubeKey.apiKey)||! /^[a-f0-9]{64}$/.test(youtubeKey.fingerprint)))throw Error('YouTube requires an explicit browser key');
   if(credential&&!youtube&&(!twitch||source.platform!=='twitch'))throw Error('Unexpected credential for public transport');
   if(twitch&&(!/^[A-Za-z0-9_-]{1,128}$/.test(twitch.clientId)||! /^[A-Za-z0-9_-]{1,512}$/.test(twitch.accessToken)||! /^[a-f0-9]{64}$/.test(twitch.fingerprint)))throw Error('Invalid Twitch credential');
   const channel=normalizeViewerChannel(source.channel,source.platform);
   if(!channel)throw Error('Invalid shared channel');
   if(count>=128)throw Error('Shared subscriber limit reached');
   const normalized={platform:source.platform,channel},key=source.platform+':'+channel;
   const sessionKey=twitch?key+':authorized:'+twitch.clientId+':'+twitch.fingerprint:youtube?key+':'+youtubeKey!.fingerprint:key;
   // One authenticated owner per worker/profile; never evict a live owner
   // merely because another port presents a different token or channel.
   if(twitch&&[...sessions.entries()].some(([id,room])=>room.twitchClientId&&id!==sessionKey))throw Error('Another Twitch authorization is active');
   const existing=sessions.get(sessionKey);
   const session:Session=existing??{subscribers:new Set(),widgets:createBroadcastStateCache(),credentialFingerprint:credential?.fingerprint,twitchClientId:twitch?.clientId};
   if(!existing){session.widgets.retainSources(new Set([key]));sessions.set(sessionKey,session);}
   const wantsRecent=recentChat===true&&topics.includes('chat')&&!credential&&!youtube;
   if(wantsRecent&&!session.recent){
    session.recent=createLiveReplayBuffer(20,60_000);
    session.recentTimer=setInterval(()=>session.recent?.prune(),5000);
   }
   let disposed=false;
   const subscriber:Subscriber={
    topics,recentChat:wantsRecent,receive,timer:undefined,
    renew(){
     if(disposed)return;
     if(subscriber.timer!==undefined)clearTimeout(subscriber.timer);
     subscriber.timer=setTimeout(()=>{subscriber.dispose();onExpire?.();},credential?CREDENTIAL_LEASE_MS:SHARED_LEASE_MS);
    },
    revoke(){if(!disposed){subscriber.dispose();try{onRevoked?.();}catch{/* A closed port cannot prevent other revocations. */}}},
    dispose(){
     if(disposed)return;
     disposed=true;count--;
     if(subscriber.timer!==undefined)clearTimeout(subscriber.timer);
     subscriber.timer=undefined;session.subscribers.delete(subscriber);
     if(session.recent&&!Array.from(session.subscribers).some(s=>s.recentChat)){
      clearInterval(session.recentTimer);session.recentTimer=undefined;session.recent=undefined;
     }
     if(!session.subscribers.size&&sessions.get(sessionKey)===session){
      sessions.delete(sessionKey);session.handle?.dispose();
     }
    },
   };
   session.subscribers.add(subscriber);count++;subscriber.renew();
   const send=(target:Subscriber,packet:SharedPacket)=>{
    if(packet.type==='event'&&!acceptsTopic(target.topics,eventTopic(packet.value))||packet.type==='signal'&&!acceptsTopic(target.topics,signalTopic(packet.value)))return;
    try{target.receive(packet);}catch{target.dispose();}
   };
   if(existing){
    if(session.status)send(subscriber,session.status);
    if(wantsRecent&&session.state==='connected'){
     for(const value of session.recent?.snapshot()??[])if(session.subscribers.has(subscriber))send(subscriber,{type:'event',value:{...value,replay:true}});
    }
    for(const value of [...session.widgets.snapshot(),...session.widgets.observedRewardSnapshot(),...(twitch?session.widgets.twitchRewardSnapshot():[])])if(session.subscribers.has(subscriber))send(subscriber,{type:'signal',value});
   }else{
    try{
     const handle=open(normalized,packet=>{
      if(sessions.get(sessionKey)!==session)return;
      if(packet.type==='status'){
       session.status=packet;
       const state=sourceConnectionState(normalized,packet.value);
       if(session.state!==state){
        session.state=state;
        if(state!=='connected')session.recent?.apply({type:'clear'});
        session.widgets.connectionState(normalized.platform,normalized.channel,state);
       }
      }else if(packet.type==='signal')session.widgets.receive(packet.value);
      else if(session.state==='connected'&&session.recent&&!(packet.value.type==='message'&&packet.value.replay))session.recent.apply(packet.value);
      for(const target of [...session.subscribers])if(session.subscribers.has(target))send(target,packet);
     },youtubeKey?.apiKey,twitch,()=>{
      if(sessions.get(sessionKey)===session)for(const target of [...session.subscribers])target.revoke();
     },()=>[...session.subscribers].some(s=>s.topics.includes('cosmetics')));
     if(sessions.get(sessionKey)===session)session.handle=handle;else handle.dispose();
    }catch(error){subscriber.dispose();throw error;}
   }
   return {renew:subscriber.renew,dispose:subscriber.dispose};
  },
  revokeTwitchCredential(fingerprint:string){
   for(const session of [...sessions.values()])if(session.twitchClientId&&session.credentialFingerprint===fingerprint){
    for(const target of [...session.subscribers])target.revoke();
   }
  },
  revokeYouTubeCredential(fingerprint:string){
   for(const session of [...sessions.values()])if(!session.twitchClientId&&session.credentialFingerprint===fingerprint){
    for(const target of [...session.subscribers])target.revoke();
   }
  },
 };
}
