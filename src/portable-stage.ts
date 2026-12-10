import {createPortableQuery} from './portable-overlay';
import {writeOptions,type OverlayOptions,type OverlayEditorView} from './options';
import {normalizeStageRegion,STAGE_VIEWS,type StageRegion} from './stage-source';
import type {StageLayout,StageFormat} from './stage-layout';
import {readViewerSources,type ViewerSource} from './channel-choice';
export interface PortableStage {version:1;format:StageFormat;layers:{view:OverlayEditorView;query:string;region:StageRegion}[]}
type Pairing=Parameters<typeof createPortableQuery>[3];
export function createPortableStage(settings:Record<OverlayEditorView,OverlayOptions>,layout:StageLayout,enabled:readonly OverlayEditorView[],sources:readonly ViewerSource[],pairing?:Pairing):PortableStage{
 const layers=layout.order.filter(view=>enabled.includes(view)).map(view=>{
  const params=new URLSearchParams(createPortableQuery(view,writeOptions(settings[view],view),sources,pairing));
  params.set('stageCues','1');
  return {view,query:params.toString(),region:layout.regions[view]};
 });
 const stage=readPortableStage({version:1,format:layout.format,layers});
 if(!stage)throw Error('Select one to four valid stage layers.');
 return stage;
}
export function readPortableStage(raw:unknown):PortableStage|null{
 if(!raw||typeof raw!=='object')return null;
 const r=raw as Partial<PortableStage>;
 if(r.version!==1||!['landscape','portrait'].includes(r.format??'')||!Array.isArray(r.layers)||r.layers.length<1||r.layers.length>4)return null;
 const seen=new Set<OverlayEditorView>(),layers:PortableStage['layers']=[];
 for(const layer of r.layers){
  if(!layer||!STAGE_VIEWS.includes(layer.view)||seen.has(layer.view)||typeof layer.query!=='string'||layer.query.length>32768)return null;
  const region=normalizeStageRegion(layer.region);if(!region)return null;
  seen.add(layer.view);layers.push({view:layer.view,query:layer.query,region});
 }
 return {version:1,format:r.format!,layers};
}
export function renderPortableStage(template:string,stage:PortableStage){
 const marker='<script type="application/json" id="portable-stage">__OVERLAY_STAGE__</script>';
 const clean=readPortableStage(stage);
 if(!clean||template.split(marker).length!==2)throw Error('Invalid portable stage template or manifest');
 return template.replace(marker,()=>marker.replace('__OVERLAY_STAGE__',JSON.stringify(clean).replaceAll('<','\\u003c')));
}

/** Require a single, canonical portable source selection, including grants.
 * Never infer a default room or accept a hidden managed-control flag. */
export function portableStageTransportQuery(stage:PortableStage):string|null{
 const clean=readPortableStage(stage);if(!clean)return null;
 const keys=['source','live','chatProvider','nativeLocal'];
 let common:string|undefined;
 for(const layer of clean.layers){
  const params=new URLSearchParams(layer.query),sources=readViewerSources(params);
  if(['preview','profile','control','stageRehearsal','rulePreview','obsScene','debug','recentChat','sharedChat','sharedYouTube','channel','platform'].some(key=>params.has(key)))return null;
  const provider=params.get('chatProvider')??'auto';
  if(provider!=='auto'&&provider!=='chatbus'&&provider!=='chatterino')return null;
  if(sources.length?params.has('live'):params.get('live')!=='0')return null;
  try{
   const grants=params.getAll('nativeLocal').map(value=>JSON.parse(value) as {channel:string;endpoint:string});
   const canonical=new URLSearchParams(createPortableQuery(layer.view,'',sources,{provider,grants}));
   const selection=(p:URLSearchParams)=>JSON.stringify(keys.map(key=>p.getAll(key)));
   if(selection(params)!==selection(canonical))return null;
   const next=new URLSearchParams();
   for(const key of keys)for(const value of canonical.getAll(key))next.append(key,value);
   if(common!==undefined&&common!==next.toString())return null;
   common=next.toString();
  }catch{return null;}
 }
 return common??null;
}
