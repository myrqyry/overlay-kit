import {liveSourceKey} from './live-platform';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {createBroadcastStateCache} from '../server/broadcast-state';
import type {ViewerSource} from './channel-choice';
import {sourceKey} from './source-subscriptions';
import {hasLiveSourceIntent} from './preview-live';
import type {WireLiveSourceStatus} from './live-client';

export type RewardCatalogMode='local'|'hosted'|'browser'|'preview';
/** Session-local current widgets and observed reward definitions, never a redemption log.
 * Use the same source membership and validation as the relay catalog. */
export function createEditorRewardCatalog(fetcher:typeof fetch=fetch){
 const cache=createBroadcastStateCache(),active=new Set<string>();
 const sync=()=>cache.retainSources(active);
 const states=new Map<string,WireLiveSourceStatus['state']>();
 return {
  open(source:ViewerSource){active.add(sourceKey(source));sync();},
  remove(source:ViewerSource){active.delete(sourceKey(source));states.delete(sourceKey(source));sync();},
  connectionState(source:ViewerSource,state:WireLiveSourceStatus['state']){
   const key=sourceKey(source);if(!active.has(key)||states.get(key)===state)return;
   states.set(key,state);
   if(!hasLiveSourceIntent(state))cache.invalidateWidgets(key);
   else if((source.platform==='kick'||source.platform==='youtube')&&state!=='connected')cache.invalidateWidgets(key,true);
  },
  receive(source:ViewerSource,signal:SocialSignalV1){
   if(!active.has(sourceKey(source))||signal?.source?.platform!==source.platform||!signal.source.channelName||liveSourceKey(source.platform,signal.source.channelName)!==sourceKey(source)||!signal.event)return;
   cache.receive(signal);
  },
  snapshot:(source:ViewerSource)=>cache.snapshot().filter(s=>s.source.platform===source.platform&&!!s.source.channelName&&liveSourceKey(source.platform,s.source.channelName)===sourceKey(source)),
  observed:()=>cache.rewards(),
  async load(mode:RewardCatalogMode):Promise<unknown[]>{
   if(mode==='browser'||mode==='hosted')return cache.rewards();
   if(mode==='preview')return [];
   const response=await fetcher('/api/live/rewards',{cache:'no-store',credentials:'same-origin'});
   if(!response.ok)throw Error('Unavailable');
   const payload=await response.json();
   if(!Array.isArray(payload?.rewards))throw Error('Invalid catalog');
   return payload.rewards;
  }
 };
}
