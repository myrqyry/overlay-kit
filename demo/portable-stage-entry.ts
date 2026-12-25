import {bindProductionMorph} from '../src/production-morph';
import {bindSynapseLight} from '../src/synapse-browser';
import {readPortableStage} from '../src/portable-stage';
import {renderPortableOverlay} from '../src/portable-overlay';
import {createStageRelay} from '../src/stage-relay';
import {connectPreferredSource,type BrowserCapability} from '../src/browser-live-client';
import {readViewerSources} from '../src/channel-choice';
import {sourceKey} from '../src/source-subscriptions';
import type {PortableStageTransport} from '../src/portable-stage-transport';
import {createStageCueHub,type StageCueOwner} from '../src/stage-cues';
const root=document.getElementById('stage-root')!;
const frames=new Map<string,HTMLIFrameElement>();
const feeds=new Map<string,ReturnType<typeof createStageRelay>>();
const cues=createStageCueHub();
const owner:StageCueOwner={open(child,name){
 for(const [view,frame] of frames)if(frame.contentWindow===child&&frame.isConnected)return cues.open(view as Parameters<typeof cues.open>[0],name);
}};
const stageWindow=window as Window&{overlayKitStageCues?:StageCueOwner;overlayKitPortableStageTransport?:PortableStageTransport};
try{
 const manifest=readPortableStage(JSON.parse(document.getElementById('portable-stage')!.textContent!));
 const template=JSON.parse(document.getElementById('portable-template')!.textContent!) as string;
 if(!manifest||typeof template!=='string')throw Error('Invalid stage manifest');
 // The only embedded executable HTML comes from the existing build template.
 // srcdoc inherits the owning document's origin (including opaque file origins).
 const query=manifest.layers[0]!.query,params=new URLSearchParams(query);
 const sources=readViewerSources(params),transportKeys=['source','live','chatProvider','nativeLocal'];
 const transport=(q:string)=>transportKeys.map(key=>new URLSearchParams(q).getAll(key));
 if(manifest.layers.some(layer=>JSON.stringify(transport(layer.query))!==JSON.stringify(transport(query))))throw Error('Portable stage layers must share source selection');
 document.body.dataset.portableQuery=query;
 const capability:BrowserCapability={mode:'browser',platform:'twitch',platforms:['twitch','kick','youtube','tiktok'],channel:null};
 if(params.get('live')!=='0')for(const source of sources){
  if(!capability.platforms.includes(source.platform))throw Error('Unsupported portable source');
  feeds.set(sourceKey(source),createStageRelay(emit=>connectPreferredSource(capability,source,value=>emit({type:'event',value}),value=>emit({type:'status',value}),value=>emit({type:'signal',value}))));
 }
 stageWindow.overlayKitPortableStageTransport={open(child,source,receive){
  if(![...frames.values()].some(frame=>frame.isConnected&&frame.contentWindow===child))return;
  return feeds.get(sourceKey(source))?.subscribe(receive);
 }};
 stageWindow.overlayKitStageCues=owner;
 for(const [i,layer] of manifest.layers.entries()){
  const frame=document.createElement('iframe');frame.title=layer.view+' overlay';frame.dataset.view=layer.view;
  frame.allow='autoplay';frame.referrerPolicy='no-referrer';
  const {x,y,width,height}=layer.region;
  Object.assign(frame.style,{left:x+'%',top:y+'%',width:width+'%',height:height+'%',zIndex:String(i+1)});
  frame.srcdoc=renderPortableOverlay(template,layer.view,layer.query);
  frames.set(layer.view,frame);root.append(frame);
 }
 root.dataset.portableStage=manifest.format;
}catch(error){root.replaceChildren();frames.clear();dispose();console.error('Portable stage could not start',error);}
function dispose(){for(const feed of feeds.values())feed.dispose();feeds.clear();cues.dispose();delete stageWindow.overlayKitStageCues;delete stageWindow.overlayKitPortableStageTransport;frames.clear();}
window.addEventListener('pagehide',dispose,{once:true});

if(window===window.top){const morphRoot=document.getElementById('stage-root');if(morphRoot)window.addEventListener('pagehide',bindProductionMorph(morphRoot),{once:true});}

if(window===window.top){const target=document.getElementById('stage-root');if(target)window.addEventListener('pagehide',bindSynapseLight(target),{once:true});}
