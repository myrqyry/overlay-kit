import {expect,it} from 'vitest';
import {restoreStageSafeAreas,saveReservedRegion,removeReservedRegion,stageAreaWarnings} from '../src/stage-safe-areas';
const rect={x:10,y:10,width:20,height:20};
it('validates format-specific editor preferences and rejects malformed geometry',()=>{
 const state=restoreStageSafeAreas({landscape:{margin:5,regions:[{name:'Facecam',region:rect},{name:'Bad',region:{x:99,y:0,width:40,height:50}},{name:'Facecam',region:rect}]},portrait:{margin:99}});
 expect(state.landscape).toEqual({margin:5,regions:[{name:'Facecam',region:rect}]});
 expect(state.portrait).toEqual({margin:0,regions:[]});
 expect(()=>saveReservedRegion(state.landscape,'Bad',{...rect,x:90})).toThrow();
 expect(()=>saveReservedRegion(state.landscape,'Facecam',rect)).toThrow();
 const next=saveReservedRegion(state.landscape,' Camera ',{...rect,x:20},'Facecam');
 expect(next.regions).toEqual([{name:'Camera',region:{...rect,x:20}}]);
 expect(removeReservedRegion(next,'Camera').regions).toEqual([]);
 expect(state.landscape.regions[0]?.name).toBe('Facecam');
});
it('warns only for positive-area intersections and actual safe-margin overflow',()=>{
 const guide={margin:5 as const,regions:[{name:'Facecam',region:rect}]};
 expect(stageAreaWarnings({x:30,y:10,width:20,height:20},guide)).toEqual([]);
 expect(stageAreaWarnings({x:0,y:0,width:20,height:20},guide)).toEqual(['Outside safe margin','Facecam']);
 expect(stageAreaWarnings({x:5,y:5,width:90,height:90},{...guide,regions:[]})).toEqual([]);
});
