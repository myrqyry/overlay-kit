import {expect,it} from 'vitest';
import {restoreStageLayout,moveStageRegion,resizeStageRegion,reorderStageLayer,stageRegionSize} from '../src/stage-layout';
it('restores bounded regions and repairs missing or duplicated layer order',()=>{
 const layout=restoreStageLayout({version:1,order:['events','events','invalid','chat'],regions:{chat:{x:80,y:0,width:50,height:50},wall:{x:'bad'}}});
 expect(layout.order).toEqual(['events','chat','wall','avatars']);
 expect(layout.regions.chat).toEqual({x:80,y:0,width:20,height:50});
 expect(layout.regions.wall).toEqual({x:0,y:0,width:100,height:100});
});
it('moves without shrinking at stage edges and snaps to percentage increments',()=>{
 const start={x:20,y:20,width:30,height:40};
 expect(moveStageRegion(start,90,-30)).toEqual({x:70,y:0,width:30,height:40});
 expect(moveStageRegion(start,4.3,2.6)).toEqual({x:24,y:23,width:30,height:40});
 expect(start.x).toBe(20);
});
it('resizes within canvas bounds and keeps the top left anchored',()=>{
 const start={x:60,y:40,width:30,height:30};
 expect(resizeStageRegion(start,100,-100)).toEqual({x:60,y:40,width:40,height:1});
 expect(stageRegionSize({x:60,y:40,width:40,height:50},1280,720)).toEqual({width:512,height:360});
});
it('reorders only the active layers, keeping disabled layers in their slot',()=>{
 const layout=restoreStageLayout(null);
 const next=reorderStageLayer(layout,'wall',1,['wall','chat','events']);
 expect(next.order).toEqual(['chat','avatars','wall','events']);
 expect(reorderStageLayer(next,'events',1,['wall','chat','events'])).toBe(next);
 expect(layout.order).toEqual(['wall','avatars','chat','events']);
});

import {stageCanvasDimensions,snapStageRegion,updateStageRegion} from '../src/stage-layout';
import {createEditorHistory} from '../src/editor-history';

it('migrates existing layouts to landscape and restores portrait only when valid',()=>{
 expect(stageCanvasDimensions(restoreStageLayout(null).format)).toEqual({width:1280,height:720});
 expect(stageCanvasDimensions(restoreStageLayout({version:1,format:'portrait'}).format)).toEqual({width:720,height:1280});
 expect(restoreStageLayout({version:1,format:'unknown'}).format).toBe('landscape');
});
it('snaps moving layer edges and centers independently without changing size',()=>{
 const r={x:28,y:22,width:20,height:20};
 const result=snapStageRegion(r,[{x:50,y:25,width:30,height:60}],false,3,3);
 expect(result).toEqual({region:{x:30,y:25,width:20,height:20},x:50,y:25});
 expect(snapStageRegion({x:40,y:40,width:20,height:20},[],false,2,2).region).toEqual({x:40,y:40,width:20,height:20});
});
it('snaps resizing edges without moving the top left or crossing minimum size',()=>{
 expect(snapStageRegion({x:20,y:10,width:28,height:39},[],true,3,3)).toEqual({region:{x:20,y:10,width:30,height:40},x:50,y:50});
 const r={x:50,y:50,width:1,height:1};
 expect(snapStageRegion(r,[],true,3,3).region).toEqual(r);
});
it('records whole layout changes with no-op filtering and bounded independent history',()=>{
 const initial=restoreStageLayout(null),history=createEditorHistory(initial,2);
 expect(updateStageRegion(initial,'chat',initial.regions.chat)).toBe(initial);
 const changed=updateStageRegion(initial,'chat',{x:20,y:0,width:50,height:100});
 expect(history.record(changed,{label:'Move chat'})).toBe(true);
 const next=reorderStageLayer(changed,'chat',1,changed.order);
 history.record(next,{label:'Raise chat'});
 expect(history.undo()).toEqual(changed);
 expect(history.undo()).toEqual(initial);
 expect(history.redo()).toEqual(changed);
 expect(history.redo()).toEqual(next);
});

it('keeps fractional snapped coordinates stable when nudging another axis',()=>{
 const r={x:12.5,y:20.5,width:30.5,height:40.5};
 expect(moveStageRegion(r,1,0)).toEqual({...r,x:13.5});
 expect(resizeStageRegion(r,0,-1)).toEqual({...r,height:39.5});
});

import {switchStageFormat} from '../src/stage-layout';
it('initializes the other format from current geometry then preserves independent placements and order',()=>{
 const landscape=updateStageRegion(restoreStageLayout(null),'chat',{x:60,y:0,width:40,height:100});
 const portrait=switchStageFormat(landscape,'portrait');
 expect(portrait.regions.chat).toEqual(landscape.regions.chat);
 const edited=reorderStageLayer(updateStageRegion(portrait,'chat',{x:0,y:65,width:100,height:35}),'chat',1,portrait.order);
 const back=switchStageFormat(edited,'landscape');
 expect(back.regions.chat).toEqual(landscape.regions.chat);
 expect(back.order).toEqual(landscape.order);
 const restored=switchStageFormat(restoreStageLayout(JSON.parse(JSON.stringify(back))),'portrait');
 expect(restored.regions.chat).toEqual(edited.regions.chat);
 expect(restored.order).toEqual(edited.order);
 expect(switchStageFormat(back,'landscape')).toBe(back);
});
