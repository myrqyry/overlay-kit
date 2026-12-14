/** Shared finite visual transitions. Keep established keyframe names for
 * compatible source consumers; each surface retains its own duration/lifecycle. */
export const SHARED_VISUAL_ENTRANCES=['iris-open','diagonal-reveal','rubber-stamp','color-bloom','prism-reveal','pigment-wash','soft-land','wave','twist'] as const;
export const SHARED_VISUAL_EXITS=['iris-close','diagonal-wipe','rubber-peel','color-drain','prism-dissolve','afterglow','wave','twist'] as const;
export type SharedVisualEntrance=typeof SHARED_VISUAL_ENTRANCES[number];
export type SharedVisualExit=typeof SHARED_VISUAL_EXITS[number];
const colorEntrances=new Set<string>(['color-bloom','prism-reveal','pigment-wash']);
const colorExits=new Set<string>(['color-drain','prism-dissolve','afterglow']);
export function sharedEntranceName(effect:string):string|undefined{
 return SHARED_VISUAL_ENTRANCES.some(x=>x===effect)?(colorEntrances.has(effect)?'wall-in-':'chat-in-')+effect:undefined;
}
export function sharedExitName(effect:string):string|undefined{
 return SHARED_VISUAL_EXITS.some(x=>x===effect)?(colorExits.has(effect)?'wall-out-':'chat-out-')+effect:undefined;
}
