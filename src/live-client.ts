import {acceptsTopic,eventTopic,signalTopic,type LiveTopic} from './live-topics';
export type {LiveTopic} from './live-topics';
import {RELAY_HEARTBEAT_VERSION,RELAY_HEARTBEAT_TIMEOUT_MS,RELAY_HANDSHAKE_TIMEOUT_MS} from './relay-heartbeat';
import type { DisplayMessage,DisplayBadge,DisplayNamePaint } from './chatbus';
import type { OverlayLiveEvent } from './live';
import { normalizeViewerChannel,normalizeViewerPlatform,type ViewerPlatform } from './channel-choice';
import type { SocialSignalV1 } from '@myrqyry/chatbus';
export interface LiveConsumer {
  receive(message: DisplayMessage): unknown;
  updateBadges?(messageId:string,badges:readonly DisplayBadge[]):unknown;
  updateIdentity?(messageId:string,identity:{badges?:readonly DisplayBadge[];namePaint?:DisplayNamePaint|null}):unknown;
  removeMessage(messageId: string): unknown;
  removeUser(target: { sourceId?:string; userId?: string; username?: string }): unknown;
  removeSource?(sourceId:string):unknown;
  clear(): void;
}
export function applyLiveEvent(consumer: LiveConsumer, event: OverlayLiveEvent): void {
  switch (event.type) {
    case 'message': consumer.receive(event.message); break;
    case 'badges': consumer.updateBadges?.(event.messageId,event.badges); break;
    case 'identity': consumer.updateIdentity?.(event.messageId,event); break;
    case 'delete': consumer.removeMessage(event.messageId); break;
    case 'user-clear': consumer.removeUser(event); break;
    case 'clear': event.sourceId ? consumer.removeSource?.(event.sourceId) : consumer.clear(); break;
  }
}
export interface EventSubHealth {reason:'subscribed'|'degraded'|'revoked'|'repaired';active:string[]}
export interface WireLiveSourceStatus {
  provider?:'chatterino'|'chatbus';
  eventSub?:EventSubHealth;
  emoteFailures?:string[];
  emoteRetrying?:boolean;
  platform?: ViewerPlatform|null;
  channel: string | null;
  state: 'idle'|'connecting'|'connected'|'reconnecting'|'disconnected'|'error';
  emotes: 'idle'|'loading'|'ready'|'degraded';
  badges: 'idle'|'loading'|'ready'|'degraded';
  error: string | null;
}
/** Keep readiness truthful while a failed optional catalog is retried. */
export function describeEmoteReadiness(status?:{emotes:string;emoteFailures?:string[];emoteRetrying?:boolean}){
 const state=status?.emotes??'idle';
 if(state!=='degraded')return state;
 const failures=status?.emoteFailures?.length?': '+status.emoteFailures.join(', '):'';
 return state+failures+(status?.emoteRetrying?' (retrying automatically)':'');
}
export interface WireLiveStatus extends WireLiveSourceStatus {
  sources?:WireLiveSourceStatus[];
  widgetSnapshot?:boolean;
}
/** An independent source client: WebSocket receives a server-owned stream.
 * It never needs the editor or its BroadcastChannel to stay open. */
export function connectLiveSource(
  onEvent: (event: OverlayLiveEvent) => void,
  onStatus?: (status: WireLiveStatus) => void,
  onSignal?: (signal: SocialSignalV1) => void,
  options?: {endpoint?: '/live' | '/api/live';platform?:ViewerPlatform;channel?:string;topics?:readonly LiveTopic[]},
) {
  let disposed = false;
  let socket: WebSocket | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let attempts = 0;
  let watchdog: ReturnType<typeof setTimeout> | null = null;
  let lastStatus:WireLiveStatus|undefined;
  const target = new URL(options?.endpoint??'/live', location.href);
  target.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  if(options?.endpoint==='/api/live' && options.channel){
    const platform=normalizeViewerPlatform(options.platform)??'twitch';
    const selected=normalizeViewerChannel(options.channel,platform);
    if(selected){
      target.searchParams.set('channel',selected);
      if(platform!=='twitch')target.searchParams.set('platform',platform);
    }
  }
  if(options?.topics)target.searchParams.set('topics',options.topics.join(','));
  const clearWatchdog=()=>{
    if(watchdog!==null){clearTimeout(watchdog);watchdog=null;}
  };
  const schedule = () => {
    if (disposed || retry!==null) return;
    const cap = Math.min(15000, 500 * 2 ** Math.min(attempts++, 5));
    const backoff = Math.max(250,Math.floor(Math.random()*cap));
    retry = setTimeout(() => {retry = null;open();},backoff);
  };
  const retire=(current:WebSocket,close:boolean)=>{
    if(socket!==current)return;
    socket=null;
    clearWatchdog();
    current.onopen=current.onmessage=current.onclose=current.onerror=null;
    if(close)current.close();
    schedule();
    if(options?.endpoint==='/api/live')onStatus?.({platform:options.platform,channel:options.channel??null,
      state:'reconnecting',emotes:'idle',badges:'idle',error:null});
    else if(lastStatus && ['connected','connecting','reconnecting'].includes(lastStatus.state)){
      const {widgetSnapshot:_,...status}=lastStatus;
      const recovering=(state:WireLiveSourceStatus['state'])=>state==='connected'||state==='connecting'?'reconnecting' as const:state;
      onStatus?.({...status,state:'reconnecting',error:null,
        ...(status.sources?{sources:status.sources.map(source=>({...source,state:recovering(source.state)}))}:{})});
    }
  };
  const armWatchdog=(current:WebSocket,delay:number)=>{
    clearWatchdog();
    watchdog=setTimeout(()=>retire(current,true),delay);
  };
  const open = () => {
    if (disposed) return;
    try {
      socket = new WebSocket(target.toString());
    } catch { schedule(); return; }
    const current = socket;
    armWatchdog(current,RELAY_HANDSHAKE_TIMEOUT_MS);
    // A legacy relay has no application heartbeat. Its quiet rooms are valid.
    current.onopen = () => { if (socket === current) clearWatchdog(); };
    current.onmessage = msg => {
      if (socket !== current || typeof msg.data !== 'string') return;
      let packet: unknown;
      try { packet = JSON.parse(msg.data); } catch { return; }
      if (!packet || typeof packet !== 'object') return;
      const result = packet as {
        type?: string; version?:unknown; event?: OverlayLiveEvent; status?: WireLiveStatus; signal?: SocialSignalV1;
      };
      if(result.type==='heartbeat'&&result.version===RELAY_HEARTBEAT_VERSION){
        attempts=0;
        armWatchdog(current,RELAY_HEARTBEAT_TIMEOUT_MS);
        return;
      }
      if (result.type === 'status' && result.status) {
        attempts=0;
        lastStatus=result.status;
        onStatus?.(result.status);
      }
      if (result.type === 'event' && result.event&&acceptsTopic(options?.topics,eventTopic(result.event))) onEvent(result.event);
      if (result.type === 'signal' && result.signal&&acceptsTopic(options?.topics,signalTopic(result.signal))) onSignal?.(result.signal);
    };
    current.onclose = () => retire(current,false);
    current.onerror = () => retire(current,true);
  };
  open();
  return {
    dispose() {
      disposed = true;
      if (retry!==null) clearTimeout(retry);
      retry=null;
      clearWatchdog();
      const old = socket;
      socket = null;
      if (old) {old.onopen = old.onmessage = old.onclose = old.onerror = null;old.close();}
    },
  };
}

export interface LiveCapability {
  mode: 'local'|'hosted';
  platform: ViewerPlatform;
  platforms: ViewerPlatform[];
  channel: string|null;
  websocketPath: '/live'|'/api/live';
}
/** Discover the actual server before opening a WebSocket. Cloud URLs cannot
 * redirect the live socket to an attacker-controlled endpoint. */
export async function getLiveCapability():Promise<LiveCapability|null> {
  try {
    const res=await fetch('/api/live/status',{headers:{Accept:'application/json'}});
    if(!res.ok||!res.headers.get('content-type')?.includes('application/json'))return null;
    const value:unknown=await res.json();
    if(!value||typeof value!=='object')return null;
    const data=value as {service?:unknown;mode?:unknown;platform?:unknown;platforms?:unknown;channel?:unknown;websocketPath?:unknown};
    if(data.service!=='overlay-kit-live')return null;
    if(data.mode==='hosted'){
      if(data.websocketPath!=='/api/live')return null;
      const platform=normalizeViewerPlatform(data.platform)??'twitch';
      const platforms=Array.isArray(data.platforms)
        ? data.platforms.flatMap(value=>{const item=normalizeViewerPlatform(value);return item?[item]:[]})
        : ['twitch','kick','youtube'] as ViewerPlatform[];
      return {mode:'hosted',platform,platforms,channel:typeof data.channel==='string'?data.channel:null,
        websocketPath:'/api/live'};
    }
    const platforms=Array.isArray(data.platforms)
      ? data.platforms.flatMap(value=>{const item=normalizeViewerPlatform(value);return item?[item]:[]})
      : ['twitch','kick','youtube'] as ViewerPlatform[];
    return {mode:'local',platform:normalizeViewerPlatform(data.platform)??'twitch',platforms,channel:null,websocketPath:'/live'};
  }catch{return null;}
}
/** Compatibility helper for local clients. */
export async function hasLiveServer():Promise<boolean> {
  return (await getLiveCapability())!==null;
}
