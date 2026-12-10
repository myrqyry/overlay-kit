import type {LiveTopic} from './live-topics';
import {connectPreferredSource,type PreferredLiveCapability} from './browser-live-client';
import {createSourceSubscriptions} from './source-subscriptions';
import type {ViewerSource} from './channel-choice';
import type {SharedPacket} from './shared-browser-transport';
import {watchBrowserTwitchAccount} from './twitch-browser-account';
import {watchBrowserYouTubeKey} from './youtube-browser-key';

type Open=(source:ViewerSource,receive:(packet:SharedPacket)=>void)=>{dispose():void};
type Options={
 receive:(source:ViewerSource,packet:SharedPacket)=>void;
 recentChat?:boolean;
 topics?:readonly LiveTopic[];
 onOpen?:(source:ViewerSource)=>void;
 onRemove?:(source:ViewerSource)=>void;
 beforeCredentialReconnect?:(source:ViewerSource)=>void;
 /** Embedded previews consume their parent's packets, not another reader. */
 previewOpen?:Open;
};
/** One document owns its source membership, credential subscriptions and
 * connection lifetime. Neither the editor nor renderer needs account watchers. */
export function createPreferredSourceSession(capability:PreferredLiveCapability,options:Options,
 open:Open=(source,receive)=>connectPreferredSource(capability,source,
  value=>receive({type:'event',value}),value=>receive({type:'status',value}),value=>receive({type:'signal',value}),options.recentChat,undefined,options.topics)) {
 let disposed=false;
 const sessions=createSourceSubscriptions<SharedPacket>((source,receive)=>{
  options.onOpen?.(source);
  return (options.previewOpen??open)(source,receive);
 },options.receive,options.onRemove);
 const reconnectProvider=(platform:'twitch'|'youtube')=>{
  if(!disposed)sessions.reconnectMatching(source=>source.platform===platform,options.beforeCredentialReconnect);
 };
 const stopWatchers=capability.mode==='browser'&&!capability.nativeBridge&&!options.previewOpen
  ?[watchBrowserTwitchAccount(()=>reconnectProvider('twitch')),watchBrowserYouTubeKey(()=>reconnectProvider('youtube'))]:[];
 return {
  sync(sources:readonly ViewerSource[]){if(!disposed)sessions.sync(sources.filter(source=>capability.platforms.includes(source.platform)));},
  reconnect(source:ViewerSource){if(!disposed)sessions.reconnect(source);},
  dispose(){if(disposed)return;disposed=true;for(const stop of stopWatchers)stop();sessions.dispose();},
 };
}
