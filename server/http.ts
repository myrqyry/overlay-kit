import {createEmoteAtlasCache} from './emote-atlas-cache';
import {createStreamerbotCompatibilityServer,type CompatibilityOptions} from '@myrqyry/chatbus/streamerbot-server';
import {createLocalStreamerbotSource,type CompanionStreamerbotConfig} from './streamerbot-source';
import {createEventInspector} from './event-inspector';
import {createSystemMediaReader} from './system-media';
import {parseLiveTopics,eventTopic,signalTopic,acceptsTopic,type LiveTopic} from '../src/live-topics';
import {createStageLayouts} from './stage-layouts';
import {normalizeStageLayoutWrite,stageTarget,stageTargetKey} from '../src/stage-live-layout';
import {createLocalActions} from './local-actions';
import {normalizeLocalAction} from '../src/local-actions';
import {createObsProfileStream} from './obs-profile-stream';
import type {ObsSceneConfig} from './obs-scenes';
import type {OverlayEditorView} from '../src/options';
import {startRelayHeartbeat} from './relay-heartbeat';
import {sendRelayPacket} from './relay-send';
import {createSourceProfiles} from './source-profiles';
import {profileKey,normalizeSourceProfile} from '../src/source-profiles';
import {createKickBadgeCatalog,type KickBadgeCatalog} from '@myrqyry/chatbus';
import {loadTwitchSourcePortrait} from '../src/shared/twitch-source-identity';
/** Loopback-only overlay source host. One Chatbus connection fans out to
 * independent OBS/Chromium clients. Never publishes tokens or raw IRC frames. */
import { createServer, type Server as HttpServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile, readFileSync, writeFileSync } from 'node:fs';
import { resolve, extname, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { chatbusLiveSource,createLiveMixer, type LiveSource, type ServerPacket } from './hub';
import {normalizeLivePlatform,type LivePlatform} from '../src/live-platform';
import { createTwitchBadgeCatalog, type TwitchBadgeCatalog } from '../src/shared/twitch-badges';
import { fetchKickUserAvatar, fetchTwitchUserAvatar } from '@myrqyry/chatbus';
import { createUserCosmeticsResolver, type CosmeticResolver } from '../src/shared/cosmetics';
import { createGoogleFontProxy } from './font-proxy';
import { createLocalOAuth } from './oauth-local';
import {readKickClientConfig,type KickOAuthClient} from './kick-client';
import {resolveTwitchClientConfig} from './twitch-client';
import { createYouTubeSource } from './hub';
import { connectTwitchChat } from '@myrqyry/chatbus';
import {createBroadcastStateCache} from '../src/shared/broadcast-state';
import {createLiveReplayBuffer} from '../src/shared/live-replay';
import {createKickCoordinatedSource} from './kick-coordinated-source';
import type {KickTransportBinding} from '@myrqyry/chatbus';
import {verifyKickAccountIdentity,type KickIdentityStatus} from './kick-account-identity';
import {createKickSubscriptionHost} from './kick-subscription-host';
import type {KickSubscriptionRegistry} from '@myrqyry/chatbus/server';
import type {KickOfficialEventType} from '@myrqyry/chatbus';

const here = dirname(fileURLToPath(import.meta.url));
const defaultRoot = resolve(here, '../dist-demo');
const defaultConfig = resolve(here, '../.live-channel.json');
const mime: Record<string, string> = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8', '.wasm':'application/wasm',
  '.css':'text/css; charset=utf-8', '.txt':'text/plain; charset=utf-8', '.svg':'image/svg+xml',
  '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp',
  '.gif':'image/gif', '.avif':'image/avif', '.json':'application/json; charset=utf-8',
  '.ico':'image/x-icon',
};
const sendJson = (res:ServerResponse,code:number, data:unknown) => {
  res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',
    'x-content-type-options':'nosniff'});
  res.end(JSON.stringify(data));
};
const reject = (res:ServerResponse,code:number) => sendJson(res,code,{error: code === 403 ? 'Forbidden' : 'Not found'});
async function readBody(req:IncomingMessage,limit=4096): Promise<unknown> {
  let text = '';
  for await (const chunk of req) {
    text += String(chunk);
    if (text.length > limit) throw new Error('Request too large');
  }
  try {return JSON.parse(text);}catch{throw new Error('Malformed JSON');}
}

export interface LiveServerOptions {
  port?:number;
  /** Explicit host-only local OBS integration. */
  obs?:ObsSceneConfig;
  localActions?:boolean;
  /** Explicit opt-in; never expose desktop metadata from hosted endpoints. */
  systemMedia?:()=>Promise<unknown>;
  /** Opt-in bounded local event delivery diagnostics. */
  eventInspector?:boolean;
  /** Explicit prepared artwork directory; startup-only, local read-only. */
  emoteAtlasCache?:string;
  source?:LiveSource;
  /** Trusted local-only input override for one exact room. */
  streamerbot?:CompanionStreamerbotConfig;
  /** Optional read-only output of the existing native feed. */
  streamerbotOutput?:CompatibilityOptions;
  /** Host-verified identity mappings; official delivery remains opt-in. */
  kickBindings?:readonly KickTransportBinding[];
  /** Explicit opt-in by a host with an independently configured receiver.
   * Never set based on an OAuth grant or a browser request alone. */
  kickWebhookHost?:{registry:KickSubscriptionRegistry;ownershipFile:string;events:readonly KickOfficialEventType[];reconcileIntervalMs?:number};
  /** Optional shared Chatbus catalog factory for isolated hosts/tests. */
  kickBadgeCatalog?:()=>KickBadgeCatalog;
  badgeCatalog?:()=>TwitchBadgeCatalog;
  cosmetics?:()=>Pick<CosmeticResolver,'resolve'> & Partial<Pick<CosmeticResolver,'close'>>;
  root?:string;
  fontFetch?:typeof fetch;
  configPath?:string;
  profilePath?:string;
  stageLayoutPath?:string;
  restore?:boolean;
  oauthFile?:string;
  oauthFetch?:typeof fetch;
  /** Optional injected local Kick OAuth client; never sent to browsers. */
  kickClient?:KickOAuthClient;
  /** Browser-visible loopback origin when this server sits behind a local dev proxy. */
  publicOrigin?:string;
}
export async function createLiveServer(options:LiveServerOptions = {}) {
  if(options.streamerbot?.platform==='kick'&&(options.kickWebhookHost||options.kickBindings?.length)){
    throw Error('Streamer.bot Kick input cannot be combined with official Kick receiver coordination');
  }
  if(options.streamerbotOutput&&options.streamerbot&&
     (options.streamerbot.platform??'twitch')===(options.streamerbotOutput.room.platform??'twitch')&&
     (options.streamerbot.platform==='youtube'
       ?options.streamerbot.videoId===options.streamerbotOutput.room.videoId
       :options.streamerbot.channelName.trim().toLowerCase()===options.streamerbotOutput.room.channelName.trim().toLowerCase())){
    throw Error('Streamer.bot input and output cannot share the same room');
  }
  let compatibility:Awaited<ReturnType<typeof createStreamerbotCompatibilityServer>>|undefined;
  const roots = resolve(options.root ?? defaultRoot);
  const atlasCache=options.emoteAtlasCache?createEmoteAtlasCache(options.emoteAtlasCache):undefined;
  const fonts=createGoogleFontProxy(roots,options.fontFetch);
  const kickClient=options.kickClient??readKickClientConfig();
  const oauth=createLocalOAuth({file:options.oauthFile??resolve(here,'../.oauth-accounts.json'),fetcher:options.oauthFetch,clients:{
    ...(kickClient?{kick:kickClient}:{}),
    youtube:{clientId:process.env.OVERLAY_YOUTUBE_CLIENT_ID??'',clientSecret:process.env.OVERLAY_YOUTUBE_CLIENT_SECRET},
    twitch:resolveTwitchClientConfig(),
  }});
  // OAuth identity stays server-side; the websocket sees only projected chat.
  const baseSource:LiveSource=options.source??{
    connect(input){
      if(input.platform!=='youtube'&&input.platform!=='twitch')return chatbusLiveSource.connect(input);
      let canceled=false;let active:{close():void}|undefined;
      const provider=input.platform;
      void oauth.accessToken(provider).then(async token=>{
        if(canceled)return;
        if(provider==='twitch'){
          if(!token){active=chatbusLiveSource.connect(input);return;}
          const connection=await connectTwitchChat({channel:input.channel,accessToken:token,broadcasterEvents:oauth.twitchEvents().enabled,hydrateBroadcasterState:true,
            getEmotes:input.getEmotes,onEvent:input.onEvent,onError:input.onError,
            onStateChange:input.onStateChange,
            onSubscriptionStateChange:change=>{if(!canceled)input.onEventSubHealth?.({reason:change.reason,active:change.subscriptions.filter(sub=>sub.status==='enabled').map(sub=>sub.type)});}});
          if(canceled)connection.close();else active=connection;
          return;
        }
        active=createYouTubeSource({accessToken:token??process.env.OVERLAY_YOUTUBE_ACCESS_TOKEN,
          apiKey:token?undefined:process.env.OVERLAY_YOUTUBE_API_KEY}).connect(input);
      }).catch(error=>{if(!canceled){input.onStateChange?.('error');input.onError?.(error instanceof Error?error:new Error('Authenticated connection failed'));}});
      return {close(){canceled=true;active?.close();}};
    },
    emotes:(channel,platform)=>chatbusLiveSource.emotes(channel,platform),
  };
  const webhookHost=options.kickWebhookHost;
  if(webhookHost&&(!kickClient||options.kickBindings?.length))throw Error('Kick webhook host requires app credentials and exclusive account binding');
  const kickSubscriptions=webhookHost&&kickClient?createKickSubscriptionHost({client:kickClient,file:webhookHost.ownershipFile,registry:webhookHost.registry,events:webhookHost.events,fetcher:options.oauthFetch}):undefined;
  const kickCoordinator=webhookHost||options.kickBindings?.length?createKickCoordinatedSource(baseSource,options.kickBindings??[]):undefined;
  const originalSource=kickCoordinator?.source??baseSource;
  const nativeSource:LiveSource=options.streamerbotOutput?{
    connect(input){
      let closed=false;
      const handle=originalSource.connect({...input,onEvent:event=>{
        if(closed)return;
        // A compatibility consumer is not a second source or an action engine.
        try{compatibility?.publish(event);}catch{/* Never interrupt native chat. */}
        input.onEvent(event);
      }});
      return {close(){if(closed)return;closed=true;handle.close();}};
    },
    emotes:(channel,platform)=>originalSource.emotes(channel,platform),
  }:originalSource;
  const streamerbot=options.streamerbot?createLocalStreamerbotSource(nativeSource,options.streamerbot):undefined;
  const liveSource=streamerbot?.source??nativeSource;
  let kickIdentity:KickTransportBinding|undefined;
  let kickIdentityState:KickIdentityStatus['state']='unverified';
  let identityGeneration=0,identityAbort:AbortController|undefined,identityClosed=false,verifiedRevision=-1;
  let kickReconcileTimer:ReturnType<typeof setInterval>|undefined;
  const identityStatus=():KickIdentityStatus=>{
    const grant=oauth.kickGrant();
    return !grant.connected?{state:'disconnected',eventsGranted:false}:{state:kickIdentityState,eventsGranted:grant.eventsGranted,...(kickIdentity?{channelName:kickIdentity.channelName}:{})};
  };
  const clearKickIdentity=(detach=true)=>{
    identityGeneration++;identityAbort?.abort();identityAbort=undefined;kickIdentity=undefined;kickIdentityState='unverified';verifiedRevision=-1;
    if(kickSubscriptions){kickCoordinator?.setAccountBinding(undefined);if(detach)void kickSubscriptions.attach(undefined,false);}
  };
  const refreshKickIdentity=async()=>{
    if(identityClosed)return;
    const grant=oauth.kickGrant();
    if(!grant.connected||!grant.identityGranted||grant.revision!==verifiedRevision)clearKickIdentity();
    else{identityGeneration++;identityAbort?.abort();}
    const generation=identityGeneration;
    if(!grant.connected||!grant.identityGranted)return;
    const controller=new AbortController();identityAbort=controller;
    try{
      const token=await oauth.accessToken('kick');
      if(!token||!oauth.kickGrant().identityGranted)throw Error('Kick account token unavailable');
      const binding=await verifyKickAccountIdentity({accessToken:token,fetcher:options.oauthFetch,signal:controller.signal});
      if(generation!==identityGeneration||grant.revision!==oauth.kickGrant().revision)return;
      kickIdentity=binding;kickIdentityState='verified';verifiedRevision=grant.revision;
      if(kickSubscriptions&&oauth.kickGrant().eventsGranted){
        kickCoordinator?.setAccountBinding(binding);
        await kickSubscriptions.attach(binding,true);
      }else if(kickSubscriptions){kickCoordinator?.setAccountBinding(undefined);await kickSubscriptions.attach(undefined,false);}
    }catch{
      if(generation===identityGeneration){clearKickIdentity();kickIdentityState='unavailable';}
    }finally{if(identityAbort===controller)identityAbort=undefined;}
  };
  const configPath = options.configPath ?? defaultConfig;
  const profiles=createSourceProfiles(options.restore===false?undefined:options.profilePath??resolve(here,'../.source-profiles.json'));
  const stageLayouts=createStageLayouts(options.restore===false?undefined:options.stageLayoutPath??resolve(dirname(options.profilePath??options.configPath??defaultConfig),'.stage-layouts.json'));
  const obsProfiles=createObsProfileStream(profiles,options.obs);
  const actions=options.localActions?createLocalActions():undefined;
  const systemMedia=options.systemMedia?createSystemMediaReader(options.systemMedia):undefined;
  const inspector=options.eventInspector?createEventInspector():undefined;
  const sockets = new Set<WebSocket>();
  const socketTopics=new WeakMap<WebSocket,readonly LiveTopic[]>();
  const replay=createLiveReplayBuffer(50);
  const broadcastState=createBroadcastStateCache();
  const broadcast = (packet:ServerPacket) => {
    if(packet.type==='event')replay.apply(packet.event);
    if(packet.type==='status'){
      const status=packet.status as typeof packet.status&{sources?:Array<typeof packet.status>};
      broadcastState.retainStatusSources(status.sources??[]);
    }
    if(packet.type==='signal')broadcastState.receive(packet.signal);
    const topic=packet.type==='event'?eventTopic(packet.event):packet.type==='signal'?signalTopic(packet.signal):null;
    let data:string|undefined;
    let queued=0,filtered=0,failed=0;
    for (const ws of sockets) {
      if(!topic||acceptsTopic(socketTopics.get(ws),topic)){
        if(sendRelayPacket(ws,data??=JSON.stringify(packet)))queued++;else failed++;
      }else filtered++;
    }
    if(packet.type==='signal')inspector?.observe(packet.signal,{queued,filtered,failed});
  };
  const hub = createLiveMixer(liveSource,broadcast,
    options.badgeCatalog ?? createTwitchBadgeCatalog,
    options.cosmetics ?? createUserCosmeticsResolver,
    options.kickBadgeCatalog??(()=>createKickBadgeCatalog(undefined,options.source?null:undefined)),
    loadTwitchSourcePortrait, fetchKickUserAvatar, fetchTwitchUserAvatar,
    ()=>[...sockets].some(ws=>ws.readyState===WebSocket.OPEN&&acceptsTopic(socketTopics.get(ws),'cosmetics')));
  const restartProvider=(platform:LivePlatform)=>{
    const sources=hub.status().sources.filter(source=>source.platform===platform&&source.channel);
    for(const item of sources){
      hub.removeSource(item.channel!,platform);
      hub.addSource(item.channel!,platform);
    }
  };
  const persistSources=()=>{
    if(options.restore===false)return;
    const sources=hub.status().sources.flatMap(item=>
      item.platform&&item.channel?[{platform:item.platform,channel:item.channel}]:[]);
    writeFileSync(configPath,JSON.stringify({sources}),{mode:0o600});
  };
  let address = '';
  const server:HttpServer = createServer(async(req,res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://localhost');
    const path = reqUrl.pathname;
    const origin = req.headers.origin;
    const publicOrigin = options.publicOrigin?.replace(/\/$/, '');
    const sameOrigin = origin === address || Boolean(publicOrigin && origin === publicOrigin);
    if(path==='/api/emote-atlases'||path.startsWith('/api/emote-atlases/')){
      if(!atlasCache){reject(res,404);return;}
      const host=req.headers.host,loopbackProxy=publicOrigin&&new URL(publicOrigin).hostname==='127.0.0.1'?publicOrigin:undefined;
      if((host!==new URL(address).host&&(!loopbackProxy||host!==new URL(loopbackProxy).host))||
        (origin&&origin!==address&&origin!==loopbackProxy)||req.headers['sec-fetch-site']==='cross-site'){reject(res,403);return;}
      if(req.method!=='GET'){reject(res,405);return;}
      if(path==='/api/emote-atlases'){sendJson(res,200,atlasCache.catalog);return;}
      const id=path.slice('/api/emote-atlases/'.length);
      const png=/^[a-f0-9]{64}$/.test(id)?atlasCache.get(id):undefined;
      if(!png){reject(res,404);return;}
      res.writeHead(200,{'content-type':'image/png','cache-control':'private, max-age=3600','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'});
      res.end(png);return;
    }
    if(path==='/api/live/inspector'){
      if(!inspector){reject(res,404);return;}
      const host=req.headers.host,loopbackProxy=publicOrigin&&new URL(publicOrigin).hostname==='127.0.0.1'?publicOrigin:undefined;
      if((host!==new URL(address).host&&(!loopbackProxy||host!==new URL(loopbackProxy).host))||
        (origin&&origin!==address&&origin!==loopbackProxy)||req.headers['sec-fetch-site']==='cross-site'){reject(res,403);return;}
      if(req.method!=='GET'){reject(res,405);return;}
      sendJson(res,200,inspector.snapshot(hub.status().sources,sockets.size));return;
    }
    if(path==='/api/system-media'){
      if(!systemMedia){reject(res,404);return;}
      const host=req.headers.host,loopbackProxy=publicOrigin&&new URL(publicOrigin).hostname==='127.0.0.1'?publicOrigin:undefined;
      if((host!==new URL(address).host&&(!loopbackProxy||host!==new URL(loopbackProxy).host))||
        (origin&&origin!==address&&origin!==loopbackProxy)||req.headers['sec-fetch-site']==='cross-site'){reject(res,403);return;}
      if(req.method!=='GET'){reject(res,405);return;}
      const snapshot=await systemMedia.read();
      sendJson(res,snapshot?200:503,snapshot??{error:'System media unavailable'});
      return;
    }
    if(path==='/api/targets'){
      if(!actions){reject(res,404);return;}
      const host=req.headers.host,loopbackProxy=publicOrigin&&new URL(publicOrigin).hostname==='127.0.0.1'?publicOrigin:undefined;
      if((host!==new URL(address).host&&(!loopbackProxy||host!==new URL(loopbackProxy).host))||(origin&&origin!==address&&origin!==loopbackProxy)){reject(res,403);return;}
      if(req.method!=='GET'){reject(res,405);return;}
      sendJson(res,200,{targets:actions.listTargets()});return;
    }
    if(path==='/api/actions'||path==='/api/actions/stream'){
      if(!actions){reject(res,404);return;}
      const host=req.headers.host,loopbackProxy=publicOrigin&&new URL(publicOrigin).hostname==='127.0.0.1'?publicOrigin:undefined;
      if((host!==new URL(address).host&&(!loopbackProxy||host!==new URL(loopbackProxy).host))||(origin&&origin!==address&&origin!==loopbackProxy)){reject(res,403);return;}
      if(path.endsWith('/stream')){
        if(req.method!=='GET'){reject(res,405);return;}
        const view=reqUrl.searchParams.get('view'),target=reqUrl.searchParams.get('target');
        if(!profileKey(view,target)){sendJson(res,400,{error:'Invalid action target'});return;}
        if(!actions.subscribe(view!,target!,res))sendJson(res,503,{error:'Action stream limit reached'});
        return;
      }
      if(req.method!=='POST'){reject(res,405);return;}
      if(req.headers['x-overlay-action']!=='1'||req.headers['content-type']?.split(';')[0]!=='application/json'){reject(res,403);return;}
      try{
        const action=normalizeLocalAction(await readBody(req,2048));
        if(!action){sendJson(res,400,{error:'Invalid local action'});return;}
        const delivered=actions.dispatch(action);
        if(delivered<0){sendJson(res,429,{error:'Action rate limit'});return;}
        sendJson(res,delivered?200:409,{delivered});
      }catch{sendJson(res,400,{error:'Invalid local action'});}
      return;
    }
    if(path==='/api/obs/stream'){
      const host=req.headers.host;
      const loopbackProxy=publicOrigin&&new URL(publicOrigin).hostname==='127.0.0.1'?publicOrigin:undefined;
      if((host!==new URL(address).host&&(!loopbackProxy||host!==new URL(loopbackProxy).host))||
        (origin&&origin!==address&&origin!==loopbackProxy)){reject(res,403);return;}
      if(req.method!=='GET'){reject(res,405);return;}
      const view=reqUrl.searchParams.get('view'),name=reqUrl.searchParams.get('name');
      if(!profileKey(view,name)){sendJson(res,400,{error:'Invalid profile'});return;}
      if(!obsProfiles.subscribe(view as OverlayEditorView,name!,res))sendJson(res,503,{error:'OBS profile stream limit reached'});
      return;
    }
    if(path==='/api/stage-layouts'||path==='/api/stage-layouts/stream'){
      const host=req.headers.host,loopbackProxy=publicOrigin&&new URL(publicOrigin).hostname==='127.0.0.1'?publicOrigin:undefined;
      if((host!==new URL(address).host&&(!loopbackProxy||host!==new URL(loopbackProxy).host))||(origin&&origin!==address&&origin!==loopbackProxy)){reject(res,403);return;}
      if(path==='/api/stage-layouts'&&req.method==='POST'){
        if((origin!==address&&origin!==loopbackProxy)||!origin||req.headers['content-type']?.split(';')[0]!=='application/json'){reject(res,403);return;}
        try{
          const write=normalizeStageLayoutWrite(await readBody(req,65536));
          if(!write){sendJson(res,400,{error:'Invalid stage layout'});return;}
          const saved=stageLayouts.publish(write);
          if(!saved){sendJson(res,409,{error:'Stage layout changed; publish again explicitly'});return;}
          sendJson(res,200,saved);
        }catch{sendJson(res,400,{error:'Could not save stage layout'});}
        return;
      }
      if(req.method!=='GET'){reject(res,405);return;}
      const target=stageTarget(reqUrl.searchParams.get('name'),reqUrl.searchParams.get('format'));
      if(!target){sendJson(res,400,{error:'Invalid stage target'});return;}
      const key=stageTargetKey(target);
      if(path.endsWith('/stream')){
        if(!stageLayouts.subscribe(key,res))sendJson(res,503,{error:'Stage layout stream limit reached'});
        return;
      }
      const saved=stageLayouts.get(key);
      if(saved)sendJson(res,200,saved);else reject(res,404);
      return;
    }
    if(path==='/api/profiles'||path==='/api/profiles/stream'){
      const host=req.headers.host;
      if((host!==new URL(address).host&&(!publicOrigin||host!==new URL(publicOrigin).host))||(origin&&!sameOrigin)){reject(res,403);return;}
      if(path==='/api/profiles'&&req.method==='POST'){
        if(!sameOrigin||req.headers['content-type']?.split(';')[0]!=='application/json'){reject(res,403);return;}
        try{
          const profile=normalizeSourceProfile(await readBody(req,65536));
          if(!profile){sendJson(res,400,{error:'Invalid source profile'});return;}
          profiles.publish(profile);sendJson(res,200,profile);
        }catch{sendJson(res,400,{error:'Could not save source profile'});}
        return;
      }
      if(req.method!=='GET'){reject(res,405);return;}
      const key=profileKey(reqUrl.searchParams.get('view'),reqUrl.searchParams.get('name'));
      if(!key){sendJson(res,400,{error:'Invalid profile'});return;}
      if(path.endsWith('/stream')){
        if(!profiles.subscribe(key,res))sendJson(res,503,{error:'Profile stream limit reached'});
        return;
      }
      const profile=profiles.get(key);
      if(profile)sendJson(res,200,profile);else reject(res,404);
      return;
    }
    if(path.startsWith('/api/fonts/')){
      if(req.method!=='GET'){reject(res,405);return;}
      if(await fonts.handle(path,reqUrl.searchParams,res))return;
      reject(res,404);return;
    }
    if(path==='/api/oauth/status'&&req.method==='GET'){
      sendJson(res,200,{connected:oauth.status(),configured:oauth.configured(),mode:'local',twitchEvents:oauth.twitchEvents(),kickIdentity:identityStatus(),...(kickSubscriptions?{kickSubscriptions:kickSubscriptions.status()}:{})});return;
    }
    if(path==='/api/oauth/start'&&req.method==='POST'){
      if(!sameOrigin||req.headers['content-type']?.split(';')[0]!=='application/json'){reject(res,403);return;}
      try{
        const body=await readBody(req) as {provider?:unknown;broadcasterEvents?:unknown};
        if(body?.provider!=='youtube'&&body?.provider!=='twitch'&&body?.provider!=='kick')throw new Error('Unsupported OAuth provider');
        // Twitch and Kick register literal localhost HTTP callback URLs.
        // Twitch uses the visible dev port; Kick retains its existing relay callback.
        const callbackUrl=new URL(body.provider==='kick'?address:(publicOrigin??address));
        if((body.provider==='twitch'||body.provider==='kick')&&callbackUrl.hostname==='127.0.0.1')callbackUrl.hostname='localhost';
        const callbackOrigin=callbackUrl.origin;
        const response=await oauth.begin(body.provider,callbackOrigin+'/api/oauth/callback',body.broadcasterEvents===true);
        sendJson(res,200,{url:response.url});
      }catch(error){sendJson(res,400,{error:error instanceof Error?error.message:'OAuth unavailable'});}
      return;
    }
    if(path==='/api/oauth/callback'&&req.method==='GET'){
      const state=reqUrl.searchParams.get('state')??'';
      const code=reqUrl.searchParams.get('code')??'';
      const error=reqUrl.searchParams.get('error');
      const provider=reqUrl.searchParams.get('provider');
      // Callback provider is determined by the state record, never trusted from query.
      try{
        if(error)throw new Error('Provider denied authorization');
        const target=oauth.providerForState(state);
        if(provider&&provider!==target)throw new Error('Provider mismatch');
        if(!target)throw new Error('OAuth provider missing');
        await oauth.complete(target,state,code);
        if(target==='kick')await refreshKickIdentity();
        else restartProvider(target);
        res.writeHead(303,{location:target==='kick'?address+'/?oauth=connected':target==='twitch'?(publicOrigin??address)+'/?oauth=connected':'/?oauth=connected','cache-control':'no-store'});res.end();
      }catch{res.writeHead(303,{location:(publicOrigin??address)+'/?oauth=failed','cache-control':'no-store'});res.end();}
      return;
    }
    if(path==='/api/oauth/kick/identity'&&req.method==='POST'){
      if(!sameOrigin||req.headers['content-type']?.split(';')[0]!=='application/json'){reject(res,403);return;}
      await refreshKickIdentity();sendJson(res,200,{kickIdentity:identityStatus()});return;
    }
    if(path==='/api/oauth/disconnect'&&req.method==='POST'){
      if(!sameOrigin||req.headers['content-type']?.split(';')[0]!=='application/json'){reject(res,403);return;}
      try{
        const body=await readBody(req) as {provider?:unknown};
        if(body?.provider!=='youtube'&&body?.provider!=='twitch'&&body?.provider!=='kick')throw new Error('Unsupported provider');
        const cleanup=body.provider==='kick'?kickSubscriptions?.disconnect():undefined;
        if(body.provider==='kick')clearKickIdentity(false);
        oauth.disconnect(body.provider);
        await cleanup;
        if(body.provider!=='kick')restartProvider(body.provider);
        sendJson(res,200,{connected:oauth.status()});
      }catch{sendJson(res,400,{error:'Invalid provider'});}
      return;
    }
    if(path==='/api/live/rewards'&&req.method==='GET'){
      const host=req.headers.host;
      if((host!==new URL(address).host&&(!publicOrigin||host!==new URL(publicOrigin).host))||(origin&&!sameOrigin)){reject(res,403);return;}
      sendJson(res,200,{rewards:broadcastState.rewards()});return;
    }
    if (path === '/api/live/status' && req.method === 'GET') {
      sendJson(res,200,{service:'overlay-kit-live',mode:'local',platform:hub.status().platform??'twitch',
        platforms:['twitch','kick','youtube','tiktok'],status:hub.status(),clients:sockets.size,
        ...(streamerbot?{streamerbotRoom:streamerbot.room}:{})});
      return;
    }
    if (path.startsWith('/api/live/')) {
      if (req.method !== 'POST') {reject(res,405);return;}
      // Require browser same-origin: no cross-origin form/JSON requests can
      // silently retarget this workstation's stream source.
      if (!sameOrigin || req.headers['content-type']?.split(';')[0] !== 'application/json') {
        reject(res,403);return;
      }
      if (path === '/api/live/connect') {
        try {
          const data=await readBody(req) as {channel?:unknown;platform?:unknown;combine?:unknown}|null;
          if(!data||typeof data.channel!=='string')throw new Error('Channel required');
          const platform=normalizeLivePlatform(data.platform);
          if(!platform)throw new Error('Platform must be Twitch, Kick, YouTube or TikTok');
          if(data.combine===true)hub.addSource(data.channel,platform);
          else hub.connect(data.channel,platform);
          persistSources();
          sendJson(res,200,{status:hub.status()});
        } catch(error) {
          sendJson(res,400,{error:error instanceof Error?error.message:'Could not connect'});
        }
        return;
      }
      if(path==='/api/live/reconnect'){
        try{
          const data=await readBody(req) as {channel?:unknown;platform?:unknown}|null;
          const platform=normalizeLivePlatform(data?.platform);
          if(!platform||typeof data?.channel!=='string')throw Error('Platform and channel required');
          if(!hub.reconnectSource(data.channel,platform)){sendJson(res,404,{error:'Source is not connected'});return;}
          persistSources();sendJson(res,200,{status:hub.status()});
        }catch(error){sendJson(res,400,{error:error instanceof Error?error.message:'Could not reconnect'});}
        return;
      }
      if (path === '/api/live/disconnect') {
        try{
          const data=await readBody(req) as {channel?:unknown;platform?:unknown}|null;
          if(data&&typeof data.channel==='string'){
            const platform=normalizeLivePlatform(data.platform);
            if(!platform)throw new Error('Platform must be Twitch, Kick, YouTube or TikTok');
            hub.removeSource(data.channel,platform);
          }else hub.disconnect();
          persistSources();
          sendJson(res,200,{status:hub.status()});
        }catch(error){
          sendJson(res,400,{error:error instanceof Error?error.message:'Could not disconnect'});
        }
        return;
      }
      reject(res,404);return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {reject(res,405);return;}
    if (path === '/live') {reject(res,426);return;}
    let decoded: string;
    try { decoded=decodeURIComponent(path); } catch {reject(res,400);return;}
    if (decoded.includes('\0') || decoded.includes('\\') || decoded.split('/').some(x=>x.startsWith('.'))) {
      reject(res,403);return;
    }
    const target=resolve(roots,'.'+(decoded==='/'?'/index.html':decoded));
    if (target!==roots && !target.startsWith(roots+sep)) {reject(res,403);return;}
    try {
      const body=await new Promise<Buffer>((ok,bad)=>readFile(target,(err,data)=>err?bad(err):ok(data)));
      res.writeHead(200,{'content-type':mime[extname(target)] ?? 'application/octet-stream',
        'x-content-type-options':'nosniff','cache-control':'no-store'});
      res.end(req.method==='HEAD'?undefined:body);
    } catch {reject(res,404);}
  });
  const wss=new WebSocketServer({noServer:true,maxPayload:1024});
  server.on('upgrade',(req,socket,head)=>{
    const url = new URL(req.url ?? '/', 'http://localhost');
    const path=url.pathname;
    const topics=parseLiveTopics(url.searchParams.get('topics'));
    const publicOrigin = options.publicOrigin?.replace(/\/$/, '');
    const allowedOrigin = req.headers.origin===address || Boolean(publicOrigin && req.headers.origin===publicOrigin);
    if(path!=='/live'||!allowedOrigin||!topics||url.searchParams.getAll('topics').length>1){
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');socket.destroy();return;
    }
    wss.handleUpgrade(req,socket,head,ws=>{socketTopics.set(ws,topics);wss.emit('connection',ws,req);});
  });
  wss.on('connection',(ws:WebSocket)=>{
    sockets.add(ws);
    const topicsForSocket=socketTopics.get(ws)!;
    ws.on('close',()=>sockets.delete(ws));
    ws.on('error',()=>ws.terminate());
    // Browser clients have no commands on this read-only event channel.
    ws.on('message',()=>ws.close(1008,'Read-only stream'));
    if(!sendRelayPacket(ws,JSON.stringify({type:'status',status:{...hub.status(),widgetSnapshot:true}})))return;
    for(const signal of topicsForSocket.includes('signals')?broadcastState.snapshot():[])
      if(!sendRelayPacket(ws,JSON.stringify({type:'signal',signal})))return;
    for(const event of topicsForSocket.includes('chat')?replay.snapshot():[])
      if(!sendRelayPacket(ws,JSON.stringify({type:'event',event})))return;
    startRelayHeartbeat(ws);
  });
  const listenPort=options.port ?? 5220;
  await new Promise<void>((ok,bad)=>{
    server.once('error',bad);
    server.listen(listenPort,'127.0.0.1',()=>{
      server.off('error',bad);
      const port=(server.address() as {port:number}).port;
      address='http://127.0.0.1:'+port;
      ok();
    });
  });
  const closeHost=async()=>{
      identityClosed=true;clearInterval(kickReconcileTimer);clearKickIdentity(false);
      await kickSubscriptions?.close();
      systemMedia?.close();actions?.close();obsProfiles.close();profiles.close();stageLayouts.close();
      hub.close();
      await compatibility?.close();
      for(const ws of sockets)ws.terminate();
      await new Promise<void>(ok=>wss.close(()=>ok()));
      await new Promise<void>(ok=>server.close(()=>ok()));
  };
  if(options.streamerbotOutput){
    try{compatibility=await createStreamerbotCompatibilityServer(options.streamerbotOutput);}
    catch(error){await closeHost();throw error;}
  }
  if (options.restore !== false) {
    try {
      const data=JSON.parse(readFileSync(configPath,'utf8')) as {
        channel?:unknown;platform?:unknown;sources?:unknown;
      };
      if(Array.isArray(data.sources)){
        for(const item of data.sources){
          if(!item||typeof item!=='object')continue;
          const source=item as {channel?:unknown;platform?:unknown};
          const platform=normalizeLivePlatform(source.platform);
          if(platform&&typeof source.channel==='string')hub.addSource(source.channel,platform);
        }
      }else if(typeof data.channel==='string'){
        const platform=normalizeLivePlatform(data.platform)??'twitch';
        hub.connect(data.channel,platform);
      }
    } catch { /* no saved channel or invalid saved file, remain disconnected */ }
  }
  if(oauth.kickGrant().connected)void refreshKickIdentity();
  if(webhookHost){
    const interval=webhookHost.reconcileIntervalMs??300000;
    if(Number.isSafeInteger(interval)&&interval>=60000&&interval<=3600000){
      kickReconcileTimer=setInterval(()=>{if(oauth.kickGrant().connected&&!identityAbort)void refreshKickIdentity();},interval);
      kickReconcileTimer.unref();
    }
  }
  return {
    address,hub,kickCoordinator,kickSubscriptions,streamerbotOutputUrl:compatibility?.url,
    verifiedKickBinding:()=>kickIdentity?{...kickIdentity}:undefined,
    close:closeHost,
  };
}
