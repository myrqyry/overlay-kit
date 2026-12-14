import type {WallMotionMaterial} from './wall-motion-modifiers';

type DeformableMaterial=Extract<WallMotionMaterial,'gelatin'|'clay'|'paper'>;
export function isDeformableMaterial(material:WallMotionMaterial|undefined):material is DeformableMaterial {
 return material==='gelatin'||material==='clay'||material==='paper';
}
interface Deformation {x:number;y:number}
interface Rebound {amplitude:number;damping:number;frequency:number;duration:number}
const LEGACY_REBOUND:Readonly<Rebound>=Object.freeze({amplitude:.55,damping:3.8,frequency:12,duration:1.1});
const RESPONSES:Readonly<Record<DeformableMaterial,Readonly<Rebound>>>=Object.freeze({
 gelatin:Object.freeze({amplitude:.65,damping:2.6,frequency:10,duration:1.5}),
 clay:Object.freeze({amplitude:.22,damping:7,frequency:14,duration:.65}),
 paper:Object.freeze({amplitude:.3,damping:5.8,frequency:16,duration:.8}),
});
export function materialRebound(material:WallMotionMaterial|undefined):Readonly<Rebound>{
 return isDeformableMaterial(material)?RESPONSES[material]:LEGACY_REBOUND;
}
/** Whole-artwork deformation only. The caller fits its projected rectangle to
 * the available space and owns animation time, so no new RAF or DOM is needed.
 * Rigid, rubber and legacy modes deliberately retain their previous formulas. */
export function materialDeformation(material:WallMotionMaterial|undefined,approaching:boolean,progress:number,contactAge:number):Deformation|undefined{
 if(!isDeformableMaterial(material))return undefined;
 const p=Math.max(0,Math.min(1,progress)),t=Math.max(0,Math.min(8,contactAge));
 const envelope=Math.sin(Math.PI*p);
 if(approaching){
  if(material==='gelatin')return {x:1-.17*envelope,y:1+.22*envelope};
  if(material==='clay')return {x:1-.035*envelope,y:1+.045*envelope};
  const flutter=envelope*Math.sin(p*Math.PI*10);
  return {x:1+.12*flutter,y:1-.22*envelope-.08*flutter};
 }
 if(material==='gelatin'){
  const wobble=Math.exp(-3*t)*Math.cos(4*Math.PI*t);
  return {x:1+.43*wobble,y:1-.34*wobble};
 }
 if(material==='clay'){
  const compression=.65+.35*Math.exp(-4*t);
  return {x:1+.32*compression,y:1-.39*compression};
 }
 const fold=Math.exp(-5*t),flutter=.06*fold*Math.sin(24*t);
 return {x:.78-.16*fold+flutter,y:.64-.16*fold-flutter};
}
