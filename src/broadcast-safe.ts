import type {OverlayOptions} from './options';
export type BroadcastSafe='off'|'action'|'title';
export interface BroadcastInsets{top:number;right:number;bottom:number;left:number}
export function broadcastInsets(preset:unknown,clearance:unknown):BroadcastInsets{
  const margin=preset==='title'?10:preset==='action'?5:0;
  const extra=typeof clearance==='number'&&Number.isFinite(clearance)?Math.max(0,Math.min(30,Math.round(clearance))):0;
  return {top:margin,right:margin,bottom:margin+extra,left:margin};
}
export function sourceBroadcastInsets(value:OverlayOptions,view:string|undefined):BroadcastInsets{
  switch(view){
    case 'wall':return broadcastInsets(value.wallBroadcastSafe,value.wallBottomClearance);
    case 'avatars':return broadcastInsets(value.avatarBroadcastSafe,value.avatarBottomClearance);
    case 'events':return broadcastInsets(value.eventBroadcastSafe,value.eventBottomClearance);
    default:return broadcastInsets(value.chatBroadcastSafe,value.chatBottomClearance);
  }
}
/** Shared source-document geometry, not an additional scene or animation owner. */
export function applyBroadcastInsets(host:HTMLElement,insets:BroadcastInsets){
  const active=Object.values(insets).some(value=>value>0);
  if(active)host.dataset.broadcastSafe='true';else delete host.dataset.broadcastSafe;
  for(const side of ['top','right','bottom','left'] as const){
    const key='--broadcast-safe-'+side;
    if(active)host.style.setProperty(key,insets[side]+'%');else host.style.removeProperty(key);
  }
  if(active)host.style.setProperty('--broadcast-safe-height',(100-insets.top-insets.bottom)+(host.classList.contains('stage-layer-surface')?'cqh':'dvh'));
  else host.style.removeProperty('--broadcast-safe-height');
}
