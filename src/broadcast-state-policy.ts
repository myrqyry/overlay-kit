import {liveSourceKey} from './live-platform';
import type {ViewerSource} from './channel-choice';
import type {WireLiveSourceStatus,WireLiveStatus} from './live-client';

type State=WireLiveSourceStatus['state'];
export type WidgetRetention='all'|'stream'|'none';

/** Transport connectivity is not the provider's reported stream state. */
export const hasLiveSourceIntent=(state:State|undefined)=>state==='connected'||state==='connecting'||state==='reconnecting';

/** Twitch can restore broadcaster state after a transport gap. Native
 * Kick/YouTube activity cannot be assumed current until received again. */
export function widgetRetention(platform:string|null|undefined,state:State|undefined):WidgetRetention{
 if(!hasLiveSourceIntent(state))return 'none';
 return (platform==='kick'||platform==='youtube')&&state!=='connected'?'stream':'all';
}

export function broadcastSourceRef(platform:string|null|undefined,channel:string|null|undefined){
 if(!platform||!channel)return;
 return {platform,channel,key:liveSourceKey(platform,channel)};
}

/** Relay snapshots and independent clients use the same room-specific
 * state instead of mistaking an aggregate connecting status for a gap. */
export function sourceConnectionState(source:ViewerSource,status:WireLiveStatus):State{
 const key=liveSourceKey(source.platform,source.channel);
 return status.sources?.find(item=>broadcastSourceRef(item.platform,item.channel)?.key===key)?.state??status.state;
}

/** Membership is authoritative for a relay snapshot; last reported stream
 * state survives a transient native-provider gap, but polls/pins do not. */
export function broadcastMembership(sources:readonly WireLiveSourceStatus[]){
 const active=new Set<string>(),widgets=new Set<string>(),twitchChannels=new Set<string>();
 for(const source of sources){
  const ref=broadcastSourceRef(source.platform,source.channel);
  if(!ref)continue;
  const retention=widgetRetention(ref.platform,source.state);
  if(retention==='none')continue;
  active.add(ref.key);
  if(retention==='all')widgets.add(ref.key);
  if(ref.platform==='twitch')twitchChannels.add(ref.channel.toLowerCase());
 }
 return {active,widgets,twitchChannels};
}
