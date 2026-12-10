import {expect,it,vi} from 'vitest';
import {createStageSyncSession} from '../src/editor-stage-sync';
import {restoreStageLayout,updateStageRegion,switchStageFormat} from '../src/stage-layout';
import type {StageLayoutRecord,StageLayoutWrite} from '../src/stage-live-layout';
const initial=restoreStageLayout(null);
const target={name:'main',format:'landscape'} as const;
const region=(x:number)=>({x,y:0,width:40,height:100});
it('coalesces committed geometry, pins the format and stops on conflict',async()=>{
 let saved:StageLayoutRecord|undefined;
 const writes:StageLayoutWrite[]=[];
 let release:(()=>void)|undefined;
 const session=createStageSyncSession({
  read:async()=>saved,
  write:async write=>{
   writes.push(write);
   if(writes.length===2)await new Promise<void>(resolve=>release=resolve);
   if(writes.length===4)throw Error('Conflict');
   return saved={name:write.name,format:write.format,geometry:write.geometry,revision:'00000000-0000-0000-0000-00000000000'+writes.length};
  }
 },()=>{});
 await session.start(target,initial);
 expect(session.state().attached).toBe(true);
 session.commit(updateStageRegion(initial,'chat',region(10)));
 session.commit(updateStageRegion(initial,'chat',region(20)));
 session.commit(updateStageRegion(initial,'chat',region(30)));
 expect(writes).toHaveLength(2);
 session.commit(switchStageFormat(initial,'portrait'));
 release!();
 await vi.waitFor(()=>expect(session.state().busy).toBe(false));
 expect(writes).toHaveLength(3);
 expect(writes[2]?.geometry.regions.chat.x).toBe(30);
 expect(writes[2]?.expected).toBe('00000000-0000-0000-0000-000000000002');
 session.commit(updateStageRegion(initial,'chat',region(40)));
 await vi.waitFor(()=>expect(session.state().attached).toBe(false));
 expect(session.state().error).toContain('Conflict');
});
it('does not publish queued work after stop during an in-flight save',async()=>{
 let release:(()=>void)|undefined;
 let count=0;
 const session=createStageSyncSession({
  read:async()=>undefined,
  write:async w=>{count++;if(count===2)await new Promise<void>(resolve=>release=resolve);return {...w,revision:'00000000-0000-0000-0000-00000000000'+count};}
 },()=>{});
 await session.start(target,initial);
 session.commit(updateStageRegion(initial,'chat',region(20)));
 session.commit(updateStageRegion(initial,'chat',region(30)));
 session.stop();release!();
 await vi.waitFor(()=>expect(session.state().busy).toBe(false));
 expect(count).toBe(2);
 expect(session.state().attached).toBe(false);
});
