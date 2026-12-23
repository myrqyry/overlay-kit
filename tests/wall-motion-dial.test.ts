import {describe,it,expect} from 'vitest';
import {normalizeOptions} from '../src/options';
import {motionDialFields,applyMotionDial,createMotionDialVariants} from '../demo/wall-motion-dial-config';

describe('Wall motion audition',()=>{
  it('uses the canonical range bounds and only applicable motion fields',()=>{
    const base=normalizeOptions({motion:'gravity',wallSpeed:1.4,wallGravity:80});
    const fields=motionDialFields(base);
    const config=Object.fromEntries(fields.map(def=>[def.key,[base[def.key],def.min,def.max,def.step]]));
    expect(config.wallSpeed).toEqual([1.4,.25,4,.05]);
    expect(config.wallGravity).toEqual([80,-600,600,20]);
    expect(config.wallApproachMs).toBeUndefined();
    expect(config.wallTrailZoom).toBeUndefined();
    expect(config.wallMax).toBeUndefined();
    expect(motionDialFields(normalizeOptions({motion:'custom',wallImpact:'bounce'})).map(x=>x.key)).toContain('wallApproachMs');
    expect(motionDialFields(normalizeOptions({motion:'custom',wallImpact:'bounce'})).map(x=>x.key)).not.toContain('wallContactMs');
    expect(motionDialFields(normalizeOptions({wallField:'recursion'})).map(x=>x.key)).toContain('wallTrailZoom');
  });
  it('normalizes only selected finite motion values and leaves other settings intact',()=>{
    const base=normalizeOptions({motion:'gravity',wallGravity:80,wallSpeed:1.4,wallSize:99,wallStyle:'ink-wash'});
    const next=applyMotionDial(base,motionDialFields(base),{wallSpeed:20,wallGravity:73,wallSize:7,wallStyle:'plain',wallApproachMs:1000,wallWind:NaN});
    expect(next).toEqual({...base,wallSpeed:4,wallGravity:80});
    expect(base.wallSpeed).toBe(1.4);
  });
});

// Variants are disposable snapshots, not a second preference store.
it('switches and duplicates independent variants, and resets only the active one',()=>{
  const base=normalizeOptions({motion:'float',wallSpeed:1});
  const versions=createMotionDialVariants(base);
  versions.update({wallSpeed:2});
  versions.select(1);
  expect(versions.current().wallSpeed).toBe(1);
  versions.update({wallSpeed:3});
  versions.select(0);
  expect(versions.current().wallSpeed).toBe(2);
  expect(versions.duplicate()).toBe(true);
  expect(versions.current().wallSpeed).toBe(2);
  versions.reset();
  expect(versions.current().wallSpeed).toBe(1);
  versions.select(0);
  expect(versions.current().wallSpeed).toBe(2);
  for(let i=0;i<5;i++)expect(versions.duplicate()).toBe(true);
  expect(versions.duplicate()).toBe(false);
  expect(versions.count()).toBe(8);
  versions.select(99);
  expect(versions.index()).toBe(7);
});

it('changes mode and permits only its applicable canonical choices',()=>{
  const variants=createMotionDialVariants(normalizeOptions({motion:'float'}));
  variants.update({motion:'custom',wallMotionPath:'arc'});
  expect(variants.current().motion).toBe('custom');
  expect(variants.current().wallMotionPath).toBe('corkscrew');
  variants.update({wallMotionPath:'arc',wallDepthBlur:50});
  variants.update({wallFocusPlane:25,wallMotionEase:'not-an-easing'});
  expect(variants.current().wallMotionPath).toBe('arc');
  expect(variants.current().wallFocusPlane).toBe(25);
  expect(variants.current().wallMotionEase).toBe('linear');
  variants.select(1);
  expect(variants.current().motion).toBe('float');
  expect(variants.current().wallDepthBlur).toBe(0);
});
