import type {OverlayOptions} from './options';
import {isTriggerChatStyle,isTriggerPalette,type TriggerCue,type TriggerView} from './overlay-triggers';

/** Project only the active cue's appearance. Never modify saved source settings,
 * and always restore from the latest baseline, not a snapshot from cue start. */
export function projectTriggerAppearance(base:OverlayOptions,view:TriggerView,cue:Pick<TriggerCue,'effect'|'chatStyle'|'palette'>|null):OverlayOptions{
 if(!cue)return base;
 const patch:Partial<OverlayOptions>={};
 if(cue.effect==='morph'){
  if(isTriggerPalette(cue.palette)){
   if(view==='chat')patch.chatPalette=cue.palette;
   else patch.wallPalette=cue.palette;
  }
  if(view==='chat'&&!base.chatCrispKey&&isTriggerChatStyle(cue.chatStyle))patch.chatStyle=cue.chatStyle;
 }else if(view==='wall'){
  if(cue.effect==='holo-foil'||cue.effect==='ink-wash')patch.wallStyle=cue.effect;
  if(cue.effect==='bounce')patch.motion='bounce';
 }
 return Object.keys(patch).length?{...base,...patch}:base;
}
