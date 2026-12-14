import {describe,it,expect,vi,afterEach} from 'vitest';
import {depthOptics,createDepthOptics} from '../src/wall-depth-optics';
import {createWallCollisions} from '../src/wall-collisions';
import {DEFAULT_OPTIONS,normalizeOptions,readOptions,writeOptions,isOptionApplicable} from '../src/options';

afterEach(()=>vi.unstubAllGlobals());
describe('depth optics',()=>{
 const settings={wallDepthBlur:100,wallFocusPlane:100,wallDepthLight:100,wallMotionBlur:100};
 it('is opt-in with a bounded, independently adjustable focal plane',()=>{
  expect(DEFAULT_OPTIONS).toMatchObject({wallDepthBlur:0,wallFocusPlane:100,wallDepthLight:0,wallMotionBlur:0});
  const o=normalizeOptions({motion:'custom',...settings,wallFocusPlane:40});
  expect(readOptions(writeOptions(o,'wall'),'wall')).toMatchObject({...settings,wallFocusPlane:40});
  expect(isOptionApplicable('wallDepthBlur',o)).toBe(true);
  expect(isOptionApplicable('wallDepthBlur',{...o,motion:'float'})).toBe(false);
  expect(isOptionApplicable('wallDepthBlur',{...o,wallField:'vortex'})).toBe(false);
 });
 it('focus follows absolute depth, not the direction of motion',()=>{
  const near=depthOptics(0,0,2.4,settings),far=depthOptics(-1,0,.3,settings);
  expect(near.blur).toBe(0);expect(far.blur*.3).toBeCloseTo(7,1);
  expect(near.brightness).toBeGreaterThan(far.brightness);
  expect(far.saturation).toBeLessThan(1);
  expect(depthOptics(-1,0,.3,{...settings,wallFocusPlane:0}).blur).toBe(0);
 });
 it('adds bounded velocity-dependent softness without changing resting focus',()=>{
  const stationary=depthOptics(0,0,1,settings),moving=depthOptics(0,800,1,settings);
  expect(moving.blur).toBeGreaterThan(stationary.blur);
  expect(moving.blur).toBeLessThanOrEqual(10);
  expect(depthOptics(0,800,1,{...settings,wallMotionBlur:0}).blur).toBe(0);
  expect(depthOptics(-1,800,.3,{})).toEqual({blur:0,brightness:1,saturation:1});
 });
 it('limits filter ownership, composes independently of surface warp, and clears on release',()=>{
  const optics=createDepthOptics();
  const items=Array.from({length:30},()=>document.createElement('div'));
  items[0]!.style.setProperty('--wall-surface-warp','url("#existing")');
  for(const e of items)optics.apply(e,-1,500,1,settings);
  expect(items.filter(e=>e.dataset.wallDepthOptics)).toHaveLength(24);
  optics.clear(items[0]!);optics.apply(items[29]!,-1,0,1,settings);
  expect(items[29]!.dataset.wallDepthOptics).toBe('true');
  expect(items[0]!.style.getPropertyValue('--wall-surface-warp')).toBe('url("#existing")');
  optics.dispose();expect(items.some(e=>e.dataset.wallDepthOptics)).toBe(false);
 });
 it('tracks real depth in the existing loop and changes focus without restarting flight',()=>{
  const root=document.createElement('div'),sprite=document.createElement('div');root.append(sprite);
  Object.defineProperties(root,{clientWidth:{value:500},clientHeight:{value:400}});
  Object.defineProperties(sprite,{offsetWidth:{value:48},offsetHeight:{value:48},offsetLeft:{value:200},offsetTop:{value:160}});
  let seq=0;const frames=new Map<number,FrameRequestCallback>();
  vi.stubGlobal('requestAnimationFrame',(f:FrameRequestCallback)=>{frames.set(++seq,f);return seq});
  vi.stubGlobal('cancelAnimationFrame',(id:number)=>frames.delete(id));
  const step=(t:number)=>{const fs=[...frames.values()];frames.clear();fs.forEach(f=>f(t));};
  const sim=createWallCollisions(root);
  try{
   sim.setMode('custom');sim.setModifiers({wallMotionMaterial:'rigid',wallMotionPath:'straight',wallApproachMs:1000,...settings,wallMotionBlur:0});sim.setEnabled(true);sim.track('a',sprite);
   for(let i=0;i<12;i++)step(i*50);
   expect(sprite.dataset.wallDepthOptics).toBe('true');
   const before=parseFloat(sprite.style.scale);
   sim.setModifiers({wallFocusPlane:0});step(600);
   expect(parseFloat(sprite.style.scale)).toBeGreaterThan(before);
   expect(frames.size).toBe(1);
   sim.setMode('collide');expect(sprite.dataset.wallDepthOptics).toBeUndefined();
   expect(sprite.style.getPropertyValue('--wall-depth-filter')).toBe('');
  }finally{sim.dispose();}
  expect(frames.size).toBe(0);
 });
});
