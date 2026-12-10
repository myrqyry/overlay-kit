import {readOptions,writeOptions,type OverlayEditorView} from './options';
import {readViewerSources} from './channel-choice';
import {readChatterinoEndpoint} from './chatterino-source';

export const STAGE_VIEWS=['wall','avatars','chat','events'] as const;
export const STAGE_FRAGMENT_LIMIT=32768;
export interface StageRegion {x:number;y:number;width:number;height:number}
export interface StageLayer {view:OverlayEditorView;query:string;region:StageRegion;native?:string;enabled?:false}
export interface StageSnapshot {version:1|2;layers:StageLayer[]}
const full:StageRegion={x:0,y:0,width:100,height:100};
const isView=(value:unknown):value is OverlayEditorView=>STAGE_VIEWS.some(view=>view===value);
const record=(value:unknown):Record<string,unknown>|null=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
export function normalizeStageRegion(value:unknown):StageRegion|null{
 const r=record(value);
 if(!r)return null;
 const {x,y,width,height}=r;
 if(typeof x!=='number'||typeof y!=='number'||typeof width!=='number'||typeof height!=='number'||![x,y,width,height].every(Number.isFinite))return null;
 const left=clamp(x,0,99),top=clamp(y,0,99);
 return {x:left,y:top,width:clamp(width,1,100-left),height:clamp(height,1,100-top)};
}
function canonicalQuery(view:OverlayEditorView,query:string):string{
 const params=new URLSearchParams(query);
 const clean=new URLSearchParams(writeOptions(readOptions(query,view),view));
 const sources=readViewerSources(params);
 if(sources.length>8)throw Error('Stage supports at most eight sources per layer');
 for(const source of sources)clean.append('source',source.platform+':'+source.channel);
 if(params.get('live')==='0'||(!sources.length&&(params.has('source')||params.has('channel'))))clean.set('live','0');
 for(const key of ['recentChat','sharedChat','sharedYouTube','debug']) {
  const v=params.get(key);if(v==='0'||v==='1')clean.set(key,v);
 }
 const provider=params.get('chatProvider');
 if(provider==='chatbus'||provider==='chatterino')clean.set('chatProvider',provider);
 return clean.toString();
}
function normalizeSnapshot(value:unknown):StageSnapshot|null{
 const r=record(value);
 if(!r||(r.version!==1&&r.version!==2)||!Array.isArray(r.layers)||r.layers.length<1||r.layers.length>4)return null;
 const layers:StageLayer[]=[],seen=new Set<OverlayEditorView>();
 for(const raw of r.layers){
  const l=record(raw);
  if(!l||!isView(l.view)||seen.has(l.view)||typeof l.query!=='string'||l.query.length>STAGE_FRAGMENT_LIMIT)return null;
  const region=normalizeStageRegion(l.region);
  if(!region)return null;
  let native:string|undefined;
  if(l.native!==undefined){
   if(typeof l.native!=='string')return null;
   const endpoint=readChatterinoEndpoint('#chatterino='+encodeURIComponent(l.native));
   if(!endpoint)return null;
   native=endpoint;
  }
  if(l.enabled!==undefined&&(r.version!==2||typeof l.enabled!=='boolean'))return null;
  seen.add(l.view);
  layers.push({view:l.view,query:canonicalQuery(l.view,l.query),region,...(native?{native}:{}),...(l.enabled===false?{enabled:false as const}:{})});
 }
 return {version:r.version,layers};
}
function directory(base:string):URL{
 const url=new URL('.',base);
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('Stage requires an HTTP(S) origin');
 return url;
}
export function createStageSnapshot(base:string,inputs:readonly {view:OverlayEditorView;url:string;region?:StageRegion;enabled?:boolean}[]):StageSnapshot{
 const dir=directory(base);
 const layers=inputs.map(input=>{
  if(!isView(input.view))throw Error('Invalid stage view');
  const url=new URL(input.url,dir),expected=new URL(input.view+'.html',dir);
  if(url.origin!==expected.origin||url.pathname!==expected.pathname||url.username||url.password)throw Error('Stage layers must be matching local source pages');
  const native=readChatterinoEndpoint(url.hash);
  if(native===null)throw Error('Invalid local character pairing');
  return {view:input.view,query:url.search,region:input.region??full,...(native?{native}:{}),...(input.enabled===false?{enabled:false}:{})};
 });
 const snapshot=normalizeSnapshot({version:inputs.some(input=>input.enabled!==undefined)?2:1,layers});
 if(!snapshot)throw Error('Select one to four distinct stage layers with valid geometry');
 return snapshot;
}
export function stageSnapshotURL(base:string,snapshot:StageSnapshot):string{
 const clean=normalizeSnapshot(snapshot);
 if(!clean)throw Error('Invalid stage snapshot');
 const url=new URL('stage.html',directory(base));
 url.hash=new URLSearchParams({stage:JSON.stringify(clean)}).toString();
 if(url.hash.length>STAGE_FRAGMENT_LIMIT)throw Error('Stage snapshot is too large; simplify the layer settings');
 return url.href;
}
export function readStageSnapshot(hash:string):StageSnapshot|null{
 if(hash.length>STAGE_FRAGMENT_LIMIT)return null;
 try{
  const params=new URLSearchParams(hash.startsWith('#')?hash.slice(1):hash);
  const values=params.getAll('stage');
  if(values.length!==1)return null;
  return normalizeSnapshot(JSON.parse(values[0]!));
 }catch{return null;}
}
export function stageLayerURL(base:string,layer:StageLayer):string{
 const clean=normalizeSnapshot({version:layer.enabled===false?2:1,layers:[layer]});
 if(!clean)throw Error('Invalid stage layer');
 const l=clean.layers[0]!;
 const url=new URL(l.view+'.html',directory(base));
 url.search=l.query;
 if(l.native)url.hash=new URLSearchParams({chatterino:l.native}).toString();
 return url.href;
}

/** The fast path uses the local relay's current source set, not per-layer
 * provider selection or native grants. Include disabled layers in the check:
 * a named layout can enable them later without changing its URL. */
export function flatStageEligible(url:URL,snapshot:StageSnapshot):boolean{
 return url.protocol==='http:'&&url.hostname==='127.0.0.1'&&!url.username&&!url.password&&!url.searchParams.has('rehearsal')&&snapshot.layers.every(layer=>{
  const params=new URLSearchParams(layer.query);
  return !layer.native&&!['live','source','chatProvider','debug','recentChat','sharedChat','sharedYouTube'].some(key=>params.has(key));
 });
}
/** Browser-only builds may share explicit matching public rooms. No
 * implicit default room, native grant, live layout or history override. */
export function browserFlatStageQuery(url:URL,snapshot:StageSnapshot):string|null{
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.searchParams.has('rehearsal')||url.searchParams.has('layoutSync'))return null;
 let policy:string|undefined;
 for(const layer of snapshot.layers){
  const params=new URLSearchParams(layer.query),sources=readViewerSources(params);
  if(layer.native||!sources.length||sources.some(s=>s.platform!=='twitch'&&s.platform!=='kick')||params.get('chatProvider')==='chatterino'||['live','debug','recentChat','sharedChat','sharedYouTube'].some(k=>params.has(k)))return null;
  const normalized=new URLSearchParams();
  for(const source of sources.map(s=>s.platform+':'+s.channel).sort())normalized.append('source',source);
  if(params.has('chatProvider'))normalized.set('chatProvider',params.get('chatProvider')!);
  const next=normalized.toString();
  if(policy!==undefined&&policy!==next)return null;
  policy=next;
 }
 return policy??null;
}
export function fastStageURL(standard:string,localRelay:boolean|'browser'):string|null{
 if(!localRelay)return null;
 try{
  const url=new URL(standard),snapshot=readStageSnapshot(url.hash);
  if(!url.pathname.endsWith('/stage.html')||!snapshot||!(localRelay==='browser'?browserFlatStageQuery(url,snapshot)!==null:flatStageEligible(url,snapshot)))return null;
  url.pathname=url.pathname.replace(/\/stage\.html$/,'/flat-stage.html');
  return url.href;
 }catch{return null;}
}
