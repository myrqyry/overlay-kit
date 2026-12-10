import {createStageRelay} from '../src/stage-relay';
import {connectPreferredSource,type BrowserCapability} from '../src/browser-live-client';
import {createPreferredSourceSession} from '../src/preferred-source-session';
import {readViewerSources,type ViewerSource} from '../src/channel-choice';
import {sourceKey} from '../src/source-subscriptions';
import type {SharedPacket} from '../src/shared-browser-transport';
/** One credential-aware preferred session per explicit room. No chat
 * history cache beyond the existing browser transport policy. */
export function createFlatBrowserRelay(capability:BrowserCapability,query:string){
 const feeds=new Map<string,ReturnType<typeof createStageRelay>>();
 for(const source of readViewerSources(query)){
  const key=sourceKey(source);
  feeds.set(key,createStageRelay(emit=>{
   const session=createPreferredSourceSession(capability,{
    receive:(_,packet)=>emit(packet),
    onRemove:()=>{
     emit({type:'event',value:{type:'clear',sourceId:key}});
     emit({type:'status',value:{platform:source.platform,channel:source.channel,state:'disconnected',emotes:'idle',badges:'idle',error:null}});
     const now=Date.now();
     emit({type:'signal',value:{schemaVersion:1,producer:'chatbus',source:{platform:source.platform,channelName:source.channel,origin:'replay'},event:{type:'broadcast-state-reset',occurredAtMs:now,receivedAtMs:now}}});
    },
   },(room,receive)=>connectPreferredSource(capability,room,value=>receive({type:'event',value}),value=>receive({type:'status',value}),value=>receive({type:'signal',value}),false,query));
   try{session.sync([source]);}catch(error){session.dispose();throw error;}
   return session;
  },{replayChat:false}));
 }
 return {
  open(source:ViewerSource,receive:(packet:SharedPacket)=>void){
   const feed=feeds.get(sourceKey(source));if(!feed)throw Error('Unknown stage source');
   return feed.subscribe(packet=>receive(structuredClone(packet)));
  },
  dispose(){for(const feed of feeds.values())feed.dispose();feeds.clear();},
 };
}
