import type {DisplayMessage,EmoteArtwork,ProviderEmote,MessagePart} from './chatbus';

export type EmoteSafety='off'|'flagged'|'static-only';
const flagged=(value:ProviderEmote['content'])=>value?.sexual===true||value?.edgy===true||value?.epilepsy===true;
// The four FFZ effects that actually animate in ffz-effects.css.
const animatedEffects=2048|8192|32768|65536;
const hasMotion=(flags:number|undefined)=>typeof flags==='number'&&Number.isSafeInteger(flags)&&flags>=0&&(flags&animatedEffects)!==0;
export function allowsEmoteArtwork(art:EmoteArtwork,mode:EmoteSafety):boolean{
  if(mode==='off')return true;
  if(flagged(art.content)||art.overlays.some(layer=>flagged(layer.content))||art.modifiers.some(layer=>flagged(layer.content)))return false;
  if(mode==='flagged')return true;
  return art.animated===false&&art.overlays.every(layer=>layer.animated===false&&!hasMotion(layer.flags))&&
    art.modifiers.every(layer=>!hasMotion(layer.flags));
}
/** Display-only projection. Never mutate the canonical message or moderation identity.
 * No guessing from filename extensions: missing animation metadata is unknown. */
export function filterEmoteArtwork(message:DisplayMessage,mode:EmoteSafety):DisplayMessage{
  if(mode==='off')return message;
  let changed=false;
  const parts=message.parts.map((part):MessagePart=>{
    if(part.type==='emote'&&!allowsEmoteArtwork(part.emote,mode)){
      changed=true;
      return {type:'text',text:typeof part.bits==='number'&&Number.isSafeInteger(part.bits)&&part.bits>0?'['+part.bits+' bits]':'[emote hidden]'};
    }
    if(part.type==='media'&&mode==='static-only'){
      changed=true;
      return {type:'text',text:'[media hidden]'};
    }
    return part;
  });
  return changed?{...message,parts}:message;
}
