import type {OverlayEditorView} from './options';
import type {StageLayout} from './stage-layout';
type View=OverlayEditorView;
export type StageFlags=Record<View,boolean>;
export function restoreStageLocks(raw:unknown):StageFlags{
 const r=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw as Partial<StageFlags>:{};
 return {wall:r.wall===true,chat:r.chat===true,avatars:r.avatars===true,events:r.events===true};
}
export function canReorderStageLayer(order:readonly View[],enabled:StageFlags,locks:StageFlags,view:View,direction:1|-1){
 const active=order.filter(v=>enabled[v]),index=active.indexOf(view),other=active[index+direction];
 return index>=0&&!locks[view]&&other!==undefined&&!locks[other];
}
/** Keep disabled slots fixed. Locked enabled layers are barriers to direct reordering. */
export function moveStageLayerTo(layout:StageLayout,view:View,target:View,side:'front'|'back',enabled:StageFlags,locks:StageFlags):StageLayout{
 if(view===target||!enabled[view]||!enabled[target]||locks[view])return layout;
 const active=layout.order.filter(v=>enabled[v]),from=active.indexOf(view);
 if(from<0||!active.includes(target))return layout;
 const next=active.filter(v=>v!==view),index=next.indexOf(target)+(side==='front'?1:0);
 if(index===from)return layout;
 if(active.slice(Math.min(from,index),Math.max(from,index)+1).some(v=>locks[v]))return layout;
 next.splice(index,0,view);let i=0;
 return {...layout,order:layout.order.map(v=>enabled[v]?next[i++]!:v)};
}
/** Geometric picking, not alpha sampling: locked layers are click-through. */
export function stageHit(layout:StageLayout,enabled:StageFlags,locks:StageFlags,x:number,y:number,cycleFrom?:View):View|undefined{
 const hits=layout.order.filter(v=>{
  const r=layout.regions[v];return enabled[v]&&!locks[v]&&x>=r.x&&x<=r.x+r.width&&y>=r.y&&y<=r.y+r.height;
 }).reverse();
 if(!hits.length)return;
 return hits[(hits.indexOf(cycleFrom as View)+1)%hits.length];
}
