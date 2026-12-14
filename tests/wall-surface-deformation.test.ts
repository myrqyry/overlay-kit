import {describe,it,expect,vi,afterEach} from 'vitest';
import {createWallSurfaceDeformation,surfaceDeformationLevel} from '../src/wall-surface-deformation';
import {createWallCollisions} from '../src/wall-collisions';
import {DEFAULT_OPTIONS,normalizeOptions,readOptions,writeOptions,isOptionApplicable} from '../src/options';

afterEach(()=>vi.unstubAllGlobals());
describe('physical surface deformation',()=>{
 it('is opt-in and persists in the wall URL',()=>{
  expect(DEFAULT_OPTIONS.wallSurfaceWarp).toBe(0);
  const o=normalizeOptions({motion:'custom',wallMotionMaterial:'gelatin',wallSurfaceWarp:80});
  expect(readOptions(writeOptions(o,'wall'),'wall')).toMatchObject({wallSurfaceWarp:80});
  expect(isOptionApplicable('wallSurfaceWarp',o)).toBe(true);
  expect(isOptionApplicable('wallSurfaceWarp',{...o,wallMotionMaterial:'rigid'})).toBe(false);
  expect(isOptionApplicable('wallSurfaceWarp',{...o,wallField:'vortex'})).toBe(false);
 });
 it('maps actual flight/contact state to bounded intensity levels',()=>{
  expect(surfaceDeformationLevel('gelatin',100,true,0,0)).toBe(0);
  expect(surfaceDeformationLevel('gelatin',100,true,.5,0)).toBeGreaterThan(0);
  expect(surfaceDeformationLevel('gelatin',100,false,1,0)).toBe(4);
  expect(surfaceDeformationLevel('gelatin',100,false,1,4)).toBe(0);
  expect(surfaceDeformationLevel('clay',100,false,1,4)).toBeGreaterThan(0);
  expect(surfaceDeformationLevel('paper',100,false,1,4)).toBeGreaterThan(0);
  expect(surfaceDeformationLevel('rigid',100,false,1,0)).toBe(0);
  expect(surfaceDeformationLevel('paper',0,false,1,0)).toBe(0);
 });
 it('owns one bounded filter bank per wall, isolates references and releases resources',()=>{
  const a=document.createElement('div'),b=document.createElement('div');
  const x=createWallSurfaceDeformation(a),y=createWallSurfaceDeformation(b);
  expect(a.childElementCount).toBe(0);
  const sprite=document.createElement('div');a.append(sprite);
  x.configure('paper',100);y.configure('paper',100);
  x.apply(sprite,4);
  expect(a.querySelectorAll('[data-wall-surface-resource]')).toHaveLength(1);
  expect(a.querySelectorAll('feDisplacementMap')).toHaveLength(4);
  expect(sprite.style.getPropertyValue('--wall-surface-warp')).toContain(a.querySelectorAll('filter')[3]!.id);
  expect(a.querySelector('filter')!.id).not.toBe(b.querySelector('filter')!.id);
  x.configure('gelatin',100);expect(sprite.style.getPropertyValue('--wall-surface-warp')).toBe('');
  expect(a.querySelectorAll('filter')).toHaveLength(4);
  x.dispose();y.dispose();expect(a.querySelector('svg')).toBeNull();expect(b.childElementCount).toBe(0);
 });
 it('bounds active filters and frees a slot without changing the shared bank',()=>{
  const root=document.createElement('div'),warp=createWallSurfaceDeformation(root);
  warp.configure('paper',100);
  const bank=root.querySelector('svg');
  const items=Array.from({length:30},()=>{const e=document.createElement('div');root.append(e);warp.apply(e,4);return e;});
  expect(root.querySelectorAll('[data-wall-surface-level]')).toHaveLength(24);
  warp.configure('paper',75);expect(root.querySelector('svg')).toBe(bank);
  warp.clear(items[0]!);warp.apply(items[29]!,3);
  expect(items[29]!.dataset.wallSurfaceLevel).toBe('3');
  expect(root.querySelectorAll('[data-wall-surface-level]')).toHaveLength(24);
  warp.dispose();expect(root.querySelectorAll('[data-wall-surface-level]')).toHaveLength(0);
 });
 it('applies the physical phase warp through the real collision loop, then clears on switch',()=>{
  const root=document.createElement('div'),sprite=document.createElement('div');root.append(sprite);
  Object.defineProperties(root,{clientWidth:{value:500},clientHeight:{value:400}});
  Object.defineProperties(sprite,{offsetWidth:{value:48},offsetHeight:{value:48},offsetLeft:{value:200},offsetTop:{value:160}});
  let seq=0;const frames=new Map<number,FrameRequestCallback>();
  vi.stubGlobal('requestAnimationFrame',(f:FrameRequestCallback)=>{frames.set(++seq,f);return seq});
  vi.stubGlobal('cancelAnimationFrame',(id:number)=>frames.delete(id));
  const sim=createWallCollisions(root);
  try{
   sim.setMode('custom');sim.setModifiers({wallMotionMaterial:'clay',wallSurfaceWarp:100,wallMotionPath:'straight'});sim.setEnabled(true);sim.track('a',sprite);
   for(let i=0;i<40;i++){const fs=[...frames.values()];frames.clear();fs.forEach(f=>f(i*50));}
   expect(sprite.style.getPropertyValue('--wall-surface-warp')).toContain('url(');
   expect(root.querySelectorAll('[data-wall-surface-resource]')).toHaveLength(1);
   expect(frames.size).toBe(1);
   sim.setMode('collide');
   expect(sprite.style.getPropertyValue('--wall-surface-warp')).toBe('');
   expect(root.querySelector('[data-wall-surface-resource]')).toBeNull();
  }finally{sim.dispose();}
  expect(frames.size).toBe(0);
 });
});
