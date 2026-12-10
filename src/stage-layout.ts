import {normalizeStageRegion,STAGE_VIEWS,type StageRegion} from './stage-source';
import type {OverlayEditorView} from './options';

export type StageFormat='landscape'|'portrait';
export interface StageGeometry {order:OverlayEditorView[];regions:Record<OverlayEditorView,StageRegion>}
export interface StageLayout extends StageGeometry {version:1;format:StageFormat;alternate?:StageGeometry}
export const fullStageRegion=():StageRegion=>({x:0,y:0,width:100,height:100});
const isView=(value:unknown):value is OverlayEditorView=>STAGE_VIEWS.some(v=>v===value);
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
function restoreStageGeometry(raw:unknown):StageGeometry{
 const data=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw as Partial<StageGeometry>:{};
 const order=Array.isArray(data.order)?[...new Set(data.order.filter(isView))]:[];
 for(const view of STAGE_VIEWS)if(!order.includes(view))order.push(view);
 const regions=Object.fromEntries(STAGE_VIEWS.map(view=>[view,
  normalizeStageRegion(data.regions?.[view])??fullStageRegion()])) as StageGeometry['regions'];
 return {order,regions};
}
export function restoreStageLayout(raw:unknown):StageLayout{
 const data=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw as Partial<StageLayout>:{};
 const valid=data.version===1;
 return {version:1,format:valid&&data.format==='portrait'?'portrait':'landscape',...restoreStageGeometry(valid?data:null),
  ...(valid&&data.alternate&&typeof data.alternate==='object'&&!Array.isArray(data.alternate)?{alternate:restoreStageGeometry(data.alternate)}:{})};
}
export function switchStageFormat(layout:StageLayout,format:StageFormat):StageLayout{
 if(format===layout.format)return layout;
 const previous={order:layout.order,regions:layout.regions};
 return {version:1,format,...(layout.alternate??previous),alternate:previous};
}
export function moveStageRegion(start:StageRegion,dx:number,dy:number):StageRegion{
 return {...start,x:clamp(start.x+Math.round(dx),0,100-start.width),y:clamp(start.y+Math.round(dy),0,100-start.height)};
}
export function resizeStageRegion(start:StageRegion,dx:number,dy:number):StageRegion{
 return {...start,width:clamp(start.width+Math.round(dx),1,100-start.x),height:clamp(start.height+Math.round(dy),1,100-start.y)};
}
export function reorderStageLayer(layout:StageLayout,view:OverlayEditorView,direction:1|-1,enabled:readonly OverlayEditorView[]):StageLayout{
 const active=layout.order.filter(v=>enabled.includes(v)),index=active.indexOf(view),other=active[index+direction];
 if(index<0||!other)return layout;
 const order=layout.order.map(v=>v===view?other:v===other?view:v);
 return {...layout,order};
}
export function stageRegionSize(region:StageRegion,width:number,height:number){
 return {width:Math.max(1,Math.round(width*region.width/100)),height:Math.max(1,Math.round(height*region.height/100))};
}

export function stageCanvasDimensions(format:StageFormat){return format==='portrait'?{width:720,height:1280}:{width:1280,height:720};}
export function updateStageRegion(layout:StageLayout,view:OverlayEditorView,region:StageRegion):StageLayout{
 const old=layout.regions[view];
 if(old.x===region.x&&old.y===region.y&&old.width===region.width&&old.height===region.height)return layout;
 return {...layout,regions:{...layout.regions,[view]:region}};
}
type SnapAxis={offset:number;guide?:number};
/** Choose the closest legal alignment in stage coordinates. Stable ordering
 * gives deterministic tie-breaking; an edge snap never changes move size. */
function snapAxis(start:number,size:number,targets:readonly number[],resize:boolean,threshold:number):SnapAxis{
 let best:SnapAxis={offset:0},distance=Infinity;
 const anchors=resize?[start+size]:[start,start+size,start+size/2];
 const min=resize?1-size:-start,max=100-start-size;
 for(const anchor of anchors)for(const target of targets){
  const delta=target-anchor,d=Math.abs(delta);
  if(delta>=min&&delta<=max&&d<=threshold&&d<distance){best={offset:delta,guide:target};distance=d;}
 }
 return best;
}
export function snapStageRegion(region:StageRegion,peers:readonly StageRegion[],resize:boolean,thresholdX:number,thresholdY:number):{region:StageRegion;x?:number;y?:number}{
 const xs=[0,50,100],ys=[0,50,100];
 for(const peer of peers){xs.push(peer.x,peer.x+peer.width,peer.x+peer.width/2);ys.push(peer.y,peer.y+peer.height,peer.y+peer.height/2);}
 const x=snapAxis(region.x,region.width,xs,resize,thresholdX),y=snapAxis(region.y,region.height,ys,resize,thresholdY);
 return {region:resize?{...region,width:region.width+x.offset,height:region.height+y.offset}:{...region,x:region.x+x.offset,y:region.y+y.offset},...(x.guide!==undefined?{x:x.guide}:{}),...(y.guide!==undefined?{y:y.guide}:{})};
}
