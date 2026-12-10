import {expect,it} from 'vitest';
import {restoreStageLayout,updateStageRegion} from '../src/stage-layout';
import {restoreStageLocks} from '../src/stage-edit-guards';
import {alignStageLayer,distributeStageLayers,stagePixelRegion,stagePercentRegion} from '../src/stage-precision';
const enabled={wall:true,chat:true,avatars:true,events:true},locks=restoreStageLocks({events:true});
const layout=updateStageRegion(updateStageRegion(updateStageRegion(updateStageRegion(restoreStageLayout(null),'wall',{x:5,y:10,width:10,height:20}),'avatars',{x:21,y:20,width:20,height:10}),'chat',{x:70,y:50,width:15,height:30}),'events',{x:40,y:20,width:20,height:40});
it('aligns without resizing and supports a locked reference',()=>{
 expect(alignStageLayer(layout,'chat','events','center-x',enabled,locks)?.regions.chat).toEqual({x:42.5,y:50,width:15,height:30});
 expect(alignStageLayer(layout,'chat','stage','bottom',enabled,locks)?.regions.chat.y).toBe(70);
 expect(alignStageLayer(layout,'events','stage','left',enabled,locks)).toBeNull();
 expect(alignStageLayer(layout,'chat','avatars','left',{...enabled,avatars:false},locks)).toBeNull();
});
it('refuses an alignment that would clip or resize the layer',()=>{
 const edge=updateStageRegion(layout,'events',{x:95,y:0,width:5,height:100});
 expect(alignStageLayer(edge,'chat','events','left',enabled,locks)).toBeNull();
});
it('distributes selected rectangles with equal gaps without moving endpoints or unselected layers',()=>{
 const next=distributeStageLayers(layout,['chat','wall','avatars'],'x',enabled,locks)!;
 expect(next.regions.avatars.x).toBe(32.5);
 expect(next.regions.wall).toEqual(layout.regions.wall);
 expect(next.regions.chat).toEqual(layout.regions.chat);
 expect(next.regions.events).toEqual(layout.regions.events);
 expect(next.order).toEqual(layout.order);
 expect(distributeStageLayers(layout,['wall','avatars','events'],'x',enabled,locks)).toBeNull();
 expect(distributeStageLayers(layout,['wall','avatars','avatars'],'x',enabled,locks)).toBeNull();
 expect(distributeStageLayers(updateStageRegion(layout,'chat',{x:22,y:0,width:10,height:10}),['wall','avatars','chat'],'x',enabled,locks)).toBeNull();
});
it('converts reference pixels without rounding the stored normalized geometry',()=>{
 const p=stagePercentRegion({x:17,y:25,width:513,height:241},'portrait')!;
 expect(stagePixelRegion(p,'portrait')).toEqual({x:17,y:25,width:513,height:241});
 expect(stagePercentRegion({x:719,y:0,width:2,height:20},'portrait')).toBeNull();
});
