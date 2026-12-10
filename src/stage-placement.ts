import {stageCanvasDimensions,type StageLayout} from './stage-layout';
import type {StageRegion} from './stage-source';
import type {StageFlags} from './stage-edit-guards';
import {stageAreaWarnings,type StageSafeAreas} from './stage-safe-areas';
import type {OverlayEditorView as View} from './options';
export type PlacementResult={status:'unavailable'|'no-fit'|'clear';region?:undefined}|{status:'suggested';region:StageRegion};
/** Exact finite search of obstacle boundaries and the original position.
 * Nearest feasible point in reference pixels, without resizing or moving peers. */
export function suggestStagePlacement(layout:StageLayout,view:View,areas:StageSafeAreas,enabled:StageFlags,locks:StageFlags,avoidPeers:boolean):PlacementResult{
 if(!enabled[view]||locks[view])return {status:'unavailable'};
 const r=layout.regions[view],m=areas.margin,maxX=100-m-r.width,maxY=100-m-r.height;
 if(maxX<m||maxY<m)return {status:'no-fit'};
 const obstacles=[...areas.regions,...(avoidPeers?layout.order.filter(v=>v!==view&&enabled[v]).map(v=>({name:v,region:layout.regions[v]})):[])];
 const constraints={margin:m,regions:obstacles};
 if(!stageAreaWarnings(r,constraints).length)return {status:'clear'};
 const clamp=(n:number,max:number)=>Math.max(m,Math.min(max,n));
 const xs=new Set([m,maxX,clamp(r.x,maxX)]),ys=new Set([m,maxY,clamp(r.y,maxY)]);
 for(const {region:t} of obstacles){
  xs.add(clamp(t.x-r.width,maxX));xs.add(clamp(t.x+t.width,maxX));
  ys.add(clamp(t.y-r.height,maxY));ys.add(clamp(t.y+t.height,maxY));
 }
 const {width,height}=stageCanvasDimensions(layout.format);
 let best:StageRegion|undefined,distance=Infinity;
 for(const x of xs)for(const y of ys){
  const next={...r,x,y};
  if(stageAreaWarnings(next,constraints).length)continue;
  const score=((x-r.x)*width)**2+((y-r.y)*height)**2;
  if(score<distance){best=next;distance=score;}
 }
 return best?{status:'suggested',region:best}:{status:'no-fit'};
}
