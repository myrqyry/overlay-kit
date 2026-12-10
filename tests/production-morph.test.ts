import {describe,it,expect,vi} from 'vitest';
import {bindProductionMorph} from '../src/production-morph';
describe('source-targeted production opacity',()=>{
 it('interpolates from actual opacity, retains stop, ignores old/stale and unrelated terminal frames',()=>{
  const root=document.createElement('div');root.style.opacity='.8';document.body.append(root);
  vi.useFakeTimers();vi.setSystemTime(10000);
  const dispose=bindProductionMorph(root,window);
  const send=(progress:number,state=1,session='1',opacity=20,timestamp=Date.now())=>window.dispatchEvent(new CustomEvent('synapseProductionMorphV1',{detail:{version:1,session,progress,eased:progress,state,duration:1600,timestamp,opacity}}));
  try{
   send(0);expect(Number(root.style.opacity)).toBe(.8);
   vi.advanceTimersByTime(80);send(.5);expect(Number(root.style.opacity)).toBeCloseTo(.5);
   vi.advanceTimersByTime(80);send(.5,3);expect(Number(root.style.opacity)).toBeCloseTo(.5);
   vi.advanceTimersByTime(80);send(1,2);expect(Number(root.style.opacity)).toBeCloseTo(.5);
   send(1,2,'2');expect(Number(root.style.opacity)).toBeCloseTo(.5);
   send(0,1,'2',100,9000);expect(Number(root.style.opacity)).toBeCloseTo(.5);
   send(0,1,'2',100);vi.advanceTimersByTime(80);send(.5,1,'2',100);expect(Number(root.style.opacity)).toBeCloseTo(.75);
   vi.advanceTimersByTime(80);send(1,2,'2',100);expect(Number(root.style.opacity)).toBe(1);
   dispose();send(0,1,'3',0);expect(Number(root.style.opacity)).toBe(1);
  }finally{dispose();root.remove();vi.useRealTimers();}
 });
 it('late join does not snap; expiry freezes rather than catching up',()=>{
  const root=document.createElement('div');root.style.opacity='1';document.body.append(root);
  vi.useFakeTimers();vi.setSystemTime(20000);
  const dispose=bindProductionMorph(root,window);
  const send=(progress:number,state=1)=>window.dispatchEvent(new CustomEvent('synapseProductionMorphV1',{detail:{version:1,session:'3',progress,eased:progress,state,duration:2000,timestamp:Date.now(),opacity:0}}));
  try{
   send(.5);expect(Number(root.style.opacity)).toBe(1);
   vi.advanceTimersByTime(80);send(.75);expect(Number(root.style.opacity)).toBeCloseTo(.5);
   vi.advanceTimersByTime(800);send(1,2);expect(Number(root.style.opacity)).toBeCloseTo(.5);
  }finally{dispose();root.remove();vi.useRealTimers();}
 });
});
