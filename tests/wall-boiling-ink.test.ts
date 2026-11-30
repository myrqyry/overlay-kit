import {afterEach,describe,expect,it,vi} from 'vitest';
import {applyWallStylePack} from '../src/wall-style-packs';
import {normalizeOptions,writeOptions,readOptions} from '../src/options';
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks();document.body.replaceChildren();});
describe('Boiling Ink wall material',()=>{
 it('roundtrips through wall settings and mounts distinct scoped filter pools',()=>{
  expect(readOptions('?'+writeOptions(normalizeOptions({wallStyle:'boiling-ink'}),'wall'),'wall').wallStyle).toBe('boiling-ink');
  const a=document.createElement('div'),b=document.createElement('div');
  const one=applyWallStylePack(a,'boiling-ink'),two=applyWallStylePack(b,'boiling-ink');
  const ids=Array.from(a.querySelectorAll('filter')).map(f=>f.id);
  expect(ids).toHaveLength(4);
  expect(new Set([...ids,...Array.from(b.querySelectorAll('filter')).map(f=>f.id)]).size).toBe(8);
  expect(a.querySelectorAll('feDisplacementMap')).toHaveLength(4);
  expect(a.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  one.dispose();two.dispose();
  expect(a.childElementCount).toBe(0);expect(b.childElementCount).toBe(0);
 });
 it('runs only while observed on-screen and visible, freezes for reduced motion and cleans up',()=>{
  vi.useFakeTimers();
  let observerCallback:IntersectionObserverCallback|undefined;
  const disconnect=vi.fn();
  vi.stubGlobal('IntersectionObserver',class{
   constructor(cb:IntersectionObserverCallback){observerCallback=cb;}
   observe(){}disconnect=disconnect;
  });
  let reduced=false;
  const listeners=new Set<()=>void>();
  vi.stubGlobal('matchMedia',()=>({get matches(){return reduced;},addEventListener:(_:string,fn:()=>void)=>listeners.add(fn),removeEventListener:(_:string,fn:()=>void)=>listeners.delete(fn)}));
  let hidden=false;
  vi.spyOn(document,'hidden','get').mockImplementation(()=>hidden);
  const root=document.createElement('div');document.body.append(root);
  const {dispose}=applyWallStylePack(root,'boiling-ink');
  const current=()=>root.style.getPropertyValue('--wall-boil-filter');
  const original=current();
  vi.advanceTimersByTime(500);expect(current()).toBe(original);
  const intersect=(isIntersecting:boolean)=>observerCallback!([{isIntersecting} as IntersectionObserverEntry],{} as IntersectionObserver);
  intersect(true);
  vi.advanceTimersByTime(125);expect(current()).not.toBe(original);
  intersect(false);
  const stopped=current();vi.advanceTimersByTime(125);expect(current()).toBe(stopped);
  intersect(true);hidden=true;document.dispatchEvent(new Event('visibilitychange'));
  const background=current();vi.advanceTimersByTime(125);expect(current()).toBe(background);
  hidden=false;document.dispatchEvent(new Event('visibilitychange'));
  reduced=true;listeners.forEach(fn=>fn());expect(current()).toBe(original);
  vi.advanceTimersByTime(125);expect(current()).toBe(original);
  dispose();expect(disconnect).toHaveBeenCalledTimes(1);expect(listeners.size).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
 });
});
