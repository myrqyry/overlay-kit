import {describe,it,expect,vi} from 'vitest';
import {createPreviewSimulator} from '../src/preview-simulator';
describe('paced preview simulation',()=>{
 it('paces finite runs and reports completion without a lingering timer',()=>{
  vi.useFakeTimers();
  try{
   const emit=vi.fn(),changed=vi.fn();
   const sim=createPreviewSimulator(emit,changed);
   sim.start(5,2);
   vi.advanceTimersByTime(1000);expect(emit).toHaveBeenCalledTimes(5);
   vi.advanceTimersByTime(1000);expect(emit).toHaveBeenCalledTimes(10);
   expect(sim.running()).toBe(false);expect(vi.getTimerCount()).toBe(0);
  }finally{vi.useRealTimers();}
 });
 it('cancels pending emissions on stop or restart',()=>{
  vi.useFakeTimers();
  try{
   const emit=vi.fn();const sim=createPreviewSimulator(emit,()=>{});
   sim.start(80,10);vi.advanceTimersByTime(100);
   sim.stop();const before=emit.mock.calls.length;
   vi.advanceTimersByTime(5000);expect(emit).toHaveBeenCalledTimes(before);
   sim.start(5,1);sim.start(25,1);vi.advanceTimersByTime(1000);
   expect(emit).toHaveBeenCalledTimes(before+25);expect(vi.getTimerCount()).toBe(0);
  }finally{vi.useRealTimers();}
 });
});
