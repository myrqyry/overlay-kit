import {expect,it} from 'vitest';
import {restoreStageLayout,updateStageRegion,switchStageFormat} from '../src/stage-layout';
import {restoreStageCompositions,saveStageComposition,removeStageComposition} from '../src/stage-compositions';
it('saves independent named snapshots of both formats without overwriting an existing name',()=>{
 const original=restoreStageLayout(null);
 const portrait=switchStageFormat(original,'portrait');
 const layout=updateStageRegion(portrait,'chat',{x:0,y:60,width:100,height:40});
 const saved=saveStageComposition([], '  Game night  ',layout);
 expect(saved[0]?.name).toBe('Game night');
 expect(saved[0]?.layout).toEqual(layout);
 expect(saved[0]?.layout).not.toBe(layout);
 expect(()=>saveStageComposition(saved,'Game night',original)).toThrow(/already/i);
 expect(removeStageComposition(saved,'Game night')).toEqual([]);
 expect(saved).toHaveLength(1);
});
it('bounds stored compositions and drops invalid names, duplicates, and wrong schemas',()=>{
 const rows=[{name:'First',layout:restoreStageLayout(null)},{name:'First',layout:restoreStageLayout(null)},{name:' ',layout:restoreStageLayout(null)},{name:'Bad',layout:{version:9}},...Array.from({length:100},(_,i)=>({name:'Preset '+i,layout:restoreStageLayout(null)}))];
 const restored=restoreStageCompositions(rows);
 expect(restored).toHaveLength(32);
 expect(restored[0]?.name).toBe('First');
 expect(restored[1]?.name).toBe('Preset 0');
 expect(()=>saveStageComposition(restored,'Overflow',restoreStageLayout(null))).toThrow(/32/);
});
