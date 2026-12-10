import {expect,it} from 'vitest';
import {restoreStageLayout,updateStageRegion} from '../src/stage-layout';
import {restoreStageLocks,moveStageLayerTo,stageHit,canReorderStageLayer} from '../src/stage-edit-guards';
const layout=restoreStageLayout(null),enabled={wall:true,chat:true,avatars:true,events:true};
it('restores only known boolean transform locks',()=>{
 expect(restoreStageLocks({wall:true,chat:'true',unknown:true})).toEqual({wall:true,chat:false,avatars:false,events:false});
});
it('moves through enabled unlocked slots and refuses crossing locked layers',()=>{
 const locks=restoreStageLocks({avatars:true});
 expect(canReorderStageLayer(layout.order,enabled,locks,'chat',-1)).toBe(false);
 expect(moveStageLayerTo(layout,'events','wall','back',enabled,locks)).toBe(layout);
 expect(moveStageLayerTo(layout,'chat','events','front',enabled,locks).order).toEqual(['wall','avatars','events','chat']);
 expect(moveStageLayerTo(layout,'avatars','chat','front',enabled,locks)).toBe(layout);
 const hidden={...enabled,avatars:false};
 expect(moveStageLayerTo(layout,'events','wall','back',hidden,restoreStageLocks(null)).order).toEqual(['events','avatars','wall','chat']);
});
it('picks topmost unlocked visible bounds and cycles overlapping layers',()=>{
 const stage=updateStageRegion(layout,'events',{x:60,y:0,width:40,height:100});
 const locks=restoreStageLocks({chat:true});
 expect(stageHit(stage,enabled,locks,80,50)).toBe('events');
 expect(stageHit(stage,enabled,locks,80,50,'events')).toBe('avatars');
 expect(stageHit(stage,enabled,locks,20,50)).toBe('avatars');
 expect(stageHit(stage,enabled,locks,-1,50)).toBeUndefined();
});
