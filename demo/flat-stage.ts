import {mountOverlaySource} from './overlay-source-runtime';
import {readOptions,type OverlayEditorView} from '../src/options';
import {type StageSnapshot,type StageRegion} from '../src/stage-source';
import {stageChildURL,type StageLayoutRecord} from '../src/stage-live-layout';
import {createStageRelay} from '../src/stage-relay';
import {createStageCueHub} from '../src/stage-cues';
import type {BrowserCapability} from '../src/browser-live-client';
import {createFlatBrowserRelay} from './flat-browser-relay';
import type {ChannelLike} from '../src/bridge';
export {flatStageEligible} from '../src/stage-source';
function setGeometry(surface:HTMLElement,region:StageRegion,z:number){
 Object.assign(surface.style,{left:region.x+'%',top:region.y+'%',width:region.width+'%',height:region.height+'%',zIndex:String(z)});
}
/** Local-relay candidate only. The existing stage remains the default. */
export function createFlatStage(root:HTMLElement,snapshot:StageSnapshot,open:Parameters<typeof createStageRelay>[0]|{capability:BrowserCapability;query:string}){
 const relay=typeof open==='function'?createStageRelay(open):undefined,browser=typeof open==='function'?undefined:createFlatBrowserRelay(open.capability,open.query),cues=createStageCueHub();
 const layers=new Map<OverlayEditorView,{surface:HTMLElement;runtime:ReturnType<typeof mountOverlaySource>;appearance?:string}>();
 let disposed=false;
 function remove(view:OverlayEditorView){
  const mounted=layers.get(view);if(!mounted)return;
  layers.delete(view);mounted.runtime.dispose();cues.remove(view);mounted.surface.remove();
 }
 return {
  reconcile(latest?:StageLayoutRecord,content=false,animate=false){
   if(disposed)return;
   const presentation=content?latest?.presentation:undefined;
   for(const [index,layer] of snapshot.layers.entries()){
    const {view}=layer,enabled=presentation?presentation.enabled.includes(view):layer.enabled!==false;
    if(!enabled){remove(view);continue;}
    const appearance=presentation?.appearance[view];
    const region=latest?.geometry.regions[view]??layer.region,z=latest?latest.geometry.order.indexOf(view)+1:index+1;
    const mounted=layers.get(view);
    if(mounted){
     setGeometry(mounted.surface,region,z);
     if(appearance!==undefined&&appearance!==mounted.appearance){
      mounted.runtime.applySettings(readOptions(appearance,view));
      if(animate&&presentation?.reveal)mounted.runtime.reveal(presentation.reveal,z-1);
      mounted.appearance=appearance;
     }
     continue;
    }
    const surface=document.createElement('section'),scene=document.createElement('main');
    surface.className='stage-layer-surface overlay-surface';surface.dataset.view=view;
    scene.className='stage-layer-root';scene.dataset.layerView=view;
    surface.append(scene);setGeometry(surface,region,z);root.append(surface);
    const cueConstructor=class{constructor(name:string){return cues.open(view,name);}} as unknown as new(name:string)=>ChannelLike;
    try{
     const runtime=mountOverlaySource({root:scene,surface,view,sourceSearch:appearance===undefined?layer.query:new URL(stageChildURL(location.href,layer,appearance)).search,managed:{cueConstructor,...(browser&&typeof open!=='function'?{browser:{capability:open.capability,open:browser.open}}:{subscribe:receive=>relay!.subscribe(packet=>receive(structuredClone(packet)))})}});
     layers.set(view,{surface,runtime,appearance});
    }catch(error){remove(view);surface.remove();throw error;}
   }
  },
  dispose(){if(disposed)return;disposed=true;for(const view of [...layers.keys()])remove(view);relay?.dispose();browser?.dispose();cues.dispose();},
 };
}
