import {bindProductionMorph} from '../src/production-morph';
import {bindSynapseLight} from '../src/synapse-browser';
import '../src/synapse-browser.css';
import {normalizeRehearsalAction} from '../src/stage-rehearsal';
import {rehearsalPackets} from './rehearsal-packets';
import {readStageSnapshot,stageLayerURL,type StageRegion} from '../src/stage-source';
import {stageSyncTarget,subscribeStageLayout,stageChildURL,type StageLayoutRecord} from '../src/stage-live-layout';
import type {OverlayEditorView} from '../src/options';
import {createStageCueHub,type StageCueOwner} from '../src/stage-cues';
import {connectLiveSource} from '../src/live-client';
import {createStageRelay,type StageRelayOwner} from '../src/stage-relay';
const root=document.getElementById('stage-root')!;
let subscription:{dispose():void}|undefined;
let teardownRelay=()=>{};
const setGeometry=(frame:HTMLIFrameElement,region:StageRegion,z:number)=>{
 const {x,y,width,height}=region;
 Object.assign(frame.style,{left:x+'%',top:y+'%',width:width+'%',height:height+'%',zIndex:String(z)});
};
function mountStage(){
 subscription?.dispose();subscription=undefined;teardownRelay();
 root.replaceChildren();
 const snapshot=readStageSnapshot(location.hash);
 // Invalid links fail closed: never connect a default live room.
 if(!snapshot)return;
 const frames=new Map<OverlayEditorView,{frame:HTMLIFrameElement;appearance?:string}>();
 const url=new URL(location.href),rehearsal=url.searchParams.get('rehearsal')==='1',target=rehearsal?null:stageSyncTarget(url);
 const content=!!target&&url.searchParams.get('layoutContent')==='1';
 // The parent is only a relay owner; the layer still discovers its actual
 // transport. Native pairing, browser-direct and hosted sources stay separate.
 const relay=createStageRelay(emit=>connectLiveSource(value=>emit({type:'event',value}),value=>emit({type:'status',value}),value=>emit({type:'signal',value}),{endpoint:'/live'}));
 const subscriptions=new Map<Window,{dispose():void}>();
 const owner:StageRelayOwner={subscribe(child,receive){
  if(rehearsal)return;
  if(![...frames.values()].some(({frame})=>frame.contentWindow===child&&frame.isConnected))return;
  subscriptions.get(child)?.dispose();
  const inner=relay.subscribe(receive);
  const handle={dispose(){inner.dispose();if(subscriptions.get(child)===handle)subscriptions.delete(child);}};
  subscriptions.set(child,handle);return handle;
 }};
 const cues=createStageCueHub();
 const cueOwner:StageCueOwner={open(child,name){
  for(const [view,{frame}] of frames)if(frame.contentWindow===child&&frame.isConnected)return cues.open(view,name);
 }};
 const stageWindow=window as Window&{overlayKitStageRelay?:StageRelayOwner;overlayKitStageCues?:StageCueOwner};
 stageWindow.overlayKitStageCues=cueOwner;
 stageWindow.overlayKitStageRelay=owner;
 let sequence=0;
 const onRehearsal=(event:MessageEvent)=>{
  if(!rehearsal||window.parent===window||event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='overlay-kit-rehearsal-action')return;
  const action=normalizeRehearsalAction(event.data.action);if(!action)return;
  if(![...frames.values()].every(({frame})=>frame.contentDocument?.querySelector('[data-rehearsal-ready]')))return;
  for(const packet of rehearsalPackets(action,++sequence))for(const {frame} of frames.values())frame.contentWindow?.postMessage({type:'overlay-kit-rehearsal-packet',packet},location.origin);
 };
 if(rehearsal)window.addEventListener('message',onRehearsal);
 teardownRelay=()=>{window.removeEventListener('message',onRehearsal);cues.dispose();if(stageWindow.overlayKitStageCues===cueOwner)delete stageWindow.overlayKitStageCues;relay.dispose();subscriptions.clear();if(stageWindow.overlayKitStageRelay===owner)delete stageWindow.overlayKitStageRelay;};

 let latest:StageLayoutRecord|undefined;
 function reconcile(animate=false){
  for(const [index,layer] of snapshot!.layers.entries()){
   const {view}=layer,presentation=content?latest?.presentation:undefined;
   const enabled=presentation?presentation.enabled.includes(view):layer.enabled!==false;
   let mounted=frames.get(view);
   if(!enabled){if(mounted){cues.remove(view);frames.delete(view);const child=mounted.frame.contentWindow;if(child)subscriptions.get(child)?.dispose();mounted.frame.remove();}continue;}
   const appearance=presentation?.appearance[view];
   if(!mounted){
    const frame=document.createElement('iframe');
    frame.title=view+' overlay';frame.dataset.view=view;frame.referrerPolicy='no-referrer';frame.allow='autoplay';
    mounted={frame,appearance};frames.set(view,mounted);
    frame.addEventListener('load',()=>{
     const active=frames.get(view);
     if(active?.frame===frame&&active.appearance!==undefined&&frame.contentDocument?.URL===frame.src)
      frame.contentWindow?.postMessage({type:'overlay-kit-stage-appearance',query:active.appearance},location.origin);
    });
    const childURL=new URL(content?stageChildURL(location.href,layer,appearance):stageLayerURL(location.href,layer));
    if(rehearsal){
     childURL.hash='';childURL.searchParams.set('preview','1');childURL.searchParams.set('live','0');childURL.searchParams.set('rulePreview','1');childURL.searchParams.set('stageRehearsal','1');
    }else if(location.hostname==='127.0.0.1'&&!layer.native)childURL.searchParams.set('stageRelay','1');
    childURL.searchParams.set('stageCues','1');
    frame.src=childURL.href;
    setGeometry(frame,latest?.geometry.regions[view]??layer.region,latest?latest.geometry.order.indexOf(view)+1:index+1);
    root.append(frame);
   }else{
    setGeometry(mounted.frame,latest?.geometry.regions[view]??layer.region,latest?latest.geometry.order.indexOf(view)+1:index+1);
    if(appearance!==undefined&&appearance!==mounted.appearance){
     mounted.appearance=appearance;
     mounted.frame.contentWindow?.postMessage({type:'overlay-kit-stage-appearance',query:appearance,...(animate&&presentation?.reveal?{reveal:presentation.reveal,revealIndex:latest!.geometry.order.indexOf(view)}:{})},location.origin);
    }
   }
  }
 }
 reconcile();
 if(target)subscription=subscribeStageLayout(target,saved=>{const animate=!!latest&&saved.revision!==latest.revision;latest=saved;reconcile(animate);});
}
window.addEventListener('hashchange',mountStage);
window.addEventListener('pagehide',()=>{subscription?.dispose();teardownRelay();},{once:true});
mountStage();

if(window===window.top){const morphRoot=document.getElementById('stage-root');if(morphRoot)window.addEventListener('pagehide',bindProductionMorph(morphRoot),{once:true});}

if(window===window.top){const target=document.getElementById('stage-root');if(target)window.addEventListener('pagehide',bindSynapseLight(target),{once:true});}
