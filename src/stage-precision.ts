import {fullStageRegion,stageCanvasDimensions,updateStageRegion,type StageLayout,type StageFormat} from './stage-layout';
import type {StageRegion} from './stage-source';
import type {StageFlags} from './stage-edit-guards';
import type {OverlayEditorView as View} from './options';
export const ALIGNMENTS=['left','center-x','right','top','center-y','bottom'] as const;
export type Alignment=typeof ALIGNMENTS[number];
const legal=(r:StageRegion)=>[r.x,r.y,r.width,r.height].every(Number.isFinite)&&r.x>=0&&r.y>=0&&r.width>=1&&r.height>=1&&r.x+r.width<=100+1e-9&&r.y+r.height<=100+1e-9;
export function alignStageLayer(layout:StageLayout,view:View,target:View|'stage',alignment:Alignment,enabled:StageFlags,locks:StageFlags):StageLayout|null{
 if(!enabled[view]||locks[view]||target===view||(target!=='stage'&&!enabled[target]))return null;
 const r=layout.regions[view],ref=target==='stage'?fullStageRegion():layout.regions[target],next={...r};
 if(alignment==='left')next.x=ref.x;
 else if(alignment==='center-x')next.x=ref.x+(ref.width-r.width)/2;
 else if(alignment==='right')next.x=ref.x+ref.width-r.width;
 else if(alignment==='top')next.y=ref.y;
 else if(alignment==='center-y')next.y=ref.y+(ref.height-r.height)/2;
 else if(alignment==='bottom')next.y=ref.y+ref.height-r.height;
 else return null;
 return legal(next)?updateStageRegion(layout,view,next):null;
}
/** Equal edge-to-edge gaps, with the first/last rectangles unchanged. */
export function distributeStageLayers(layout:StageLayout,views:readonly View[],axis:'x'|'y',enabled:StageFlags,locks:StageFlags):StageLayout|null{
 if(views.length<3||new Set(views).size!==views.length||views.some(v=>!enabled[v]||locks[v]))return null;
 const size=axis==='x'?'width':'height';
 const sorted=[...views].sort((a,b)=>layout.regions[a][axis]-layout.regions[b][axis]||layout.order.indexOf(a)-layout.order.indexOf(b));
 const start=layout.regions[sorted[0]!][axis],last=layout.regions[sorted.at(-1)!];
 const end=last[axis]+last[size],occupied=sorted.reduce((n,v)=>n+layout.regions[v][size],0);
 const gap=(end-start-occupied)/(sorted.length-1);
 if(gap<-1e-9)return null;
 let cursor=start,next=layout;
 for(const [i,v] of sorted.entries()){
  const old=layout.regions[v],r={...old,[axis]:i===sorted.length-1?last[axis]:cursor};
  if(!legal(r))return null;
  next=updateStageRegion(next,v,r);cursor=r[axis]+r[size]+Math.max(0,gap);
 }
 return next;
}
export function stagePixelRegion(r:StageRegion,format:StageFormat):StageRegion{
 const {width,height}=stageCanvasDimensions(format);
 const round=(n:number)=>Math.round(n*1e6)/1e6;
 return {x:round(r.x*width/100),y:round(r.y*height/100),width:round(r.width*width/100),height:round(r.height*height/100)};
}
export function stagePercentRegion(r:StageRegion,format:StageFormat):StageRegion|null{
 const {width,height}=stageCanvasDimensions(format);
 const next={x:r.x/width*100,y:r.y/height*100,width:r.width/width*100,height:r.height/height*100};
 return legal(next)?next:null;
}
