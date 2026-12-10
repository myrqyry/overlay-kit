import {normalizeLookReveal,type LookReveal} from './look-reveal';
import {STAGE_VIEWS,normalizeStageRegion,stageLayerURL,type StageLayer} from './stage-source';
import {readOptions,writeOptions,type OverlayEditorView} from './options';
import type {StageFormat,StageGeometry} from './stage-layout';
export interface StageTarget {name:string;format:StageFormat}
export interface StagePresentation {enabled:OverlayEditorView[];appearance:Record<OverlayEditorView,string>;reveal?:LookReveal}
export interface StageLayoutRecord extends StageTarget {revision:string;geometry:StageGeometry;presentation?:StagePresentation}
export interface StageLayoutWrite extends StageTarget {expected:string|null;geometry:StageGeometry;presentation?:StagePresentation}
const record=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
export function stageTarget(name:unknown,format:unknown):StageTarget|null{
 return typeof name==='string'&&/^[a-z0-9][a-z0-9-]{0,47}$/.test(name)&&(format==='landscape'||format==='portrait')?{name,format}:null;
}
export const stageTargetKey=(target:StageTarget)=>target.format+':'+target.name;
const validRevision=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
export function normalizeLiveGeometry(raw:unknown):StageGeometry|null{
 const r=record(raw),regions=record(r?.regions),order=r?.order;
 if(!regions||!Array.isArray(order)||order.length!==4||new Set(order).size!==4||!STAGE_VIEWS.every(v=>order.includes(v)))return null;
 const entries=[];
 for(const view of STAGE_VIEWS){
  const region=normalizeStageRegion(regions[view]);if(!region)return null;
  entries.push([view,region]);
 }
 return {order:[...order] as StageGeometry['order'],regions:Object.fromEntries(entries) as StageGeometry['regions']};
}
export function normalizeStagePresentation(raw:unknown):StagePresentation|null{
 const r=record(raw),appearance=record(r?.appearance),enabled=r?.enabled;
 if(!appearance||!Array.isArray(enabled)||enabled.length>4||new Set(enabled).size!==enabled.length||!enabled.every(v=>STAGE_VIEWS.includes(v)))return null;
 const reveal=r?.reveal===undefined?undefined:normalizeLookReveal(r.reveal);if(reveal===null)return null;
 const entries:[OverlayEditorView,string][]=[];let total=0;
 for(const view of STAGE_VIEWS){
  const query=appearance[view];if(typeof query!=='string'||query.length>32768)return null;
  const clean=writeOptions(readOptions(query,view),view);total+=clean.length;
  if(total>32768)return null;
  entries.push([view,clean]);
 }
 return {enabled:STAGE_VIEWS.filter(v=>enabled.includes(v)),appearance:Object.fromEntries(entries) as StagePresentation['appearance'],...(reveal?{reveal}:{})};
}
/** Build the child from its original transport and the current appearance only. */
export function stageChildURL(base:string,layer:StageLayer,appearance?:string){
 const url=new URL(stageLayerURL(base,layer));
 if(appearance!==undefined){
  const original=new URLSearchParams(url.search),next=new URLSearchParams(writeOptions(readOptions(appearance,layer.view),layer.view));
  for(const key of ['source','live','recentChat','sharedChat','sharedYouTube','debug','chatProvider'])for(const value of original.getAll(key))next.append(key,value);
  url.search=next.toString();
 }
 url.searchParams.set('stageChild','1');return url.href;
}
export function normalizeStageLayoutRecord(raw:unknown):StageLayoutRecord|null{
 const r=record(raw);if(!r)return null;
 const target=stageTarget(r.name,r.format),geometry=normalizeLiveGeometry(r.geometry);
 const presentation=r.presentation===undefined?undefined:normalizeStagePresentation(r.presentation);
 return target&&geometry&&presentation!==null&&validRevision(r.revision)?{...target,revision:r.revision,geometry,...(presentation?{presentation}:{})}:null;
}
export function normalizeStageLayoutWrite(raw:unknown):StageLayoutWrite|null{
 const r=record(raw);if(!r)return null;
 const target=stageTarget(r.name,r.format),geometry=normalizeLiveGeometry(r.geometry);
 const presentation=r.presentation===undefined?undefined:normalizeStagePresentation(r.presentation);
 return target&&geometry&&presentation!==null&&(r.expected===null||validRevision(r.expected))?{...target,expected:r.expected,geometry,...(presentation?{presentation}:{})}:null;
}
export function stageLayoutEndpoint(target:StageTarget,stream=false){
 return '/api/stage-layouts'+(stream?'/stream':'')+'?'+new URLSearchParams({name:target.name,format:target.format});
}
export function stageSyncTarget(url:URL):StageTarget|null{
 if(url.protocol!=='http:'||url.hostname!=='127.0.0.1')return null;
 return stageTarget(url.searchParams.get('layoutSync'),url.searchParams.get('layoutFormat'));
}
export function stageLiveURL(snapshot:string,target:StageTarget,content=false){
 const url=new URL(snapshot);if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||!stageTarget(target.name,target.format))throw Error('Live layouts require the local loopback relay.');
 url.searchParams.set('layoutSync',target.name);url.searchParams.set('layoutFormat',target.format);if(content)url.searchParams.set('layoutContent','1');return url.href;
}
export function subscribeStageLayout(target:StageTarget,apply:(saved:StageLayoutRecord)=>void){
 const stream=new EventSource(stageLayoutEndpoint(target,true));
 stream.onmessage=event=>{
  try{const saved=normalizeStageLayoutRecord(JSON.parse(event.data));if(saved&&stageTargetKey(saved)===stageTargetKey(target))apply(saved);}
  catch{/* keep last valid layout */}
 };
 return {dispose(){stream.onmessage=null;stream.close();}};
}
