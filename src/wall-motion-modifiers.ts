/** Composable physical motion settings, independent of artwork appearance. */
export interface WallMotionModifiers {
  wallMotionPath:'straight'|'corkscrew';
  wallDepthDirection:'toward'|'away';
  wallMotionMaterial:'rigid'|'rubber';
  wallImpact:'stick'|'bounce';
}
export const DEFAULT_WALL_MOTION_MODIFIERS:Readonly<WallMotionModifiers>=Object.freeze({
  wallMotionPath:'corkscrew',wallDepthDirection:'toward',wallMotionMaterial:'rubber',wallImpact:'stick',
});
export function normalizeWallMotionModifiers(value:Partial<WallMotionModifiers>={}):WallMotionModifiers{
  return {
    wallMotionPath:value.wallMotionPath==='straight'?'straight':'corkscrew',
    wallDepthDirection:value.wallDepthDirection==='away'?'away':'toward',
    wallMotionMaterial:value.wallMotionMaterial==='rigid'?'rigid':'rubber',
    wallImpact:value.wallImpact==='bounce'?'bounce':'stick',
  };
}
