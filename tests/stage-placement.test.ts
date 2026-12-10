import {expect,it} from 'vitest';
import {restoreStageLayout,updateStageRegion} from '../src/stage-layout';
import {restoreStageLocks} from '../src/stage-edit-guards';
import {suggestStagePlacement} from '../src/stage-placement';
import {stageAreaWarnings,type StageSafeAreas} from '../src/stage-safe-areas';
const enabled={wall:true,chat:true,avatars:true,events:true},locks=restoreStageLocks({events:true});
const layout=updateStageRegion(restoreStageLayout(null),'chat',{x:65,y:10,width:25,height:20});
const areas:StageSafeAreas={margin:5,regions:[{name:'Camera',region:{x:70,y:5,width:25,height:45}}]};
it('finds the nearest legal position in reference pixels without resizing or mutating',()=>{
 const result=suggestStagePlacement(layout,'chat',areas,enabled,locks,false);
 expect(result.status).toBe('suggested');
 expect(result.region).toEqual({x:45,y:10,width:25,height:20});
 expect(stageAreaWarnings(result.region!,areas)).toEqual([]);
 expect(layout.regions.chat.x).toBe(65);
 expect(suggestStagePlacement(updateStageRegion(layout,'chat',result.region!),'chat',areas,enabled,locks,false).status).toBe('clear');
});
it('does not move locked or excluded layers, or invent a fit by resizing',()=>{
 expect(suggestStagePlacement(layout,'events',areas,enabled,locks,false).status).toBe('unavailable');
 expect(suggestStagePlacement(layout,'chat',areas,{...enabled,chat:false},locks,false).status).toBe('unavailable');
 expect(suggestStagePlacement(layout,'chat',areas,enabled,locks,true).status).toBe('no-fit');
 expect(suggestStagePlacement(layout,'wall',areas,enabled,locks,false).status).toBe('no-fit');
});
it('optionally avoids other included bounds, even locked ones; ignores disabled layers',()=>{
 const other=updateStageRegion(layout,'events',{x:45,y:10,width:25,height:20});
 const flags={wall:false,avatars:false,chat:true,events:true};
 const result=suggestStagePlacement(other,'chat',areas,flags,locks,true);
 expect(result.status).toBe('suggested');
 expect(result.region).not.toEqual({x:45,y:10,width:25,height:20});
 expect(stageAreaWarnings(result.region!,{...areas,regions:[...areas.regions,{name:'Events',region:other.regions.events}]})).toEqual([]);
 expect(suggestStagePlacement(other,'chat',areas,{...flags,events:false},locks,true).region).toEqual({x:45,y:10,width:25,height:20});
});
