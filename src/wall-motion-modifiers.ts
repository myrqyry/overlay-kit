import {DEFAULT_DEPTH_OPTICS,normalizeDepthOptics,type WallDepthOptics} from './wall-depth-optics';
/** Composable physical motion settings, independent of artwork appearance. */
export const WALL_MOTION_MATERIALS=['rigid','rubber','gelatin','clay','paper'] as const;
export type WallMotionMaterial=typeof WALL_MOTION_MATERIALS[number];
export interface WallMotionModifiers extends Partial<WallDepthOptics> {
  wallMotionPath:'straight'|'corkscrew'|'arc'|'zigzag';
  wallDepthDirection:'toward'|'away';
  wallMotionMaterial:WallMotionMaterial;
  wallImpact:'stick'|'bounce';
  wallSurfaceWarp?:number;
  wallApproachMs?:number;
  wallMotionEase?:'linear'|'accelerate'|'decelerate'|'smooth';
  wallContactMs?:number;
  wallRest?:'auto'|'adhere'|'slide';
}
export const DEFAULT_WALL_MOTION_MODIFIERS:Readonly<Required<WallMotionModifiers>>=Object.freeze({
  ...DEFAULT_DEPTH_OPTICS,wallMotionPath:'corkscrew',wallDepthDirection:'toward',wallMotionMaterial:'rubber',wallImpact:'stick',wallSurfaceWarp:0,wallApproachMs:0,wallMotionEase:'linear',wallContactMs:360,wallRest:'auto',
});
const bounded=(value:number|undefined,fallback:number,max:number)=>typeof value==='number'&&Number.isFinite(value)?Math.max(0,Math.min(max,value)):fallback;
export function normalizeWallMotionModifiers(value:Partial<WallMotionModifiers>={}):Required<WallMotionModifiers>{
  return {
    ...normalizeDepthOptics(value),
    wallMotionPath:value.wallMotionPath==='straight'||value.wallMotionPath==='arc'||value.wallMotionPath==='zigzag'?value.wallMotionPath:'corkscrew',
    wallDepthDirection:value.wallDepthDirection==='away'?'away':'toward',
    wallMotionMaterial:value.wallMotionMaterial&&WALL_MOTION_MATERIALS.includes(value.wallMotionMaterial)?value.wallMotionMaterial:'rubber',
    wallImpact:value.wallImpact==='bounce'?'bounce':'stick',
    wallSurfaceWarp:bounded(value.wallSurfaceWarp,0,100),
    wallApproachMs:bounded(value.wallApproachMs,0,3000),
    wallMotionEase:value.wallMotionEase==='accelerate'||value.wallMotionEase==='decelerate'||value.wallMotionEase==='smooth'?value.wallMotionEase:'linear',
    wallContactMs:bounded(value.wallContactMs,360,2000),
    wallRest:value.wallRest==='adhere'||value.wallRest==='slide'?value.wallRest:'auto',
  };
}
