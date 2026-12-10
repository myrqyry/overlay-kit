import type {DisplayMessage,EmoteArtwork} from './chatbus';
import {allowsEmoteArtwork,type EmoteSafety} from './emote-safety';
import {validateInlineParts,type RichSocialSignal} from './event-inline-evidence';

export function particleImageUrl(value:unknown):string|undefined{
 if(typeof value!=='string'||value.length>2048)return;
 try{const u=new URL(value);if((u.protocol==='https:'||u.protocol==='http:')&&!u.username&&!u.password)return u.href;}catch{}
}
export function particleUrls(values:Iterable<unknown>):string[]{
 const result=new Set<string>();let inspected=0;
 for(const value of values){if(++inspected>64)break;const url=particleImageUrl(value);if(url)result.add(url);if(result.size>=4)break;}
 return [...result];
}
function selectArtwork(arts:EmoteArtwork[],mode:EmoteSafety){
 // Never amplify known flagged content, even when the ordinary feed allows it.
 return particleUrls(arts.slice(0,32).flatMap(a=>{
  if(!a||!Array.isArray(a.overlays)||!Array.isArray(a.modifiers)||a.overlays.length>16||a.modifiers.length>16||[...a.overlays,...a.modifiers].some(layer=>!layer||typeof layer!=='object'))return [];
  if(!allowsEmoteArtwork(a,mode==='static-only'?'static-only':'flagged')||a.emojiService||
      a.modifiers.some(m=>(m.flags&1)!==0)||a.overlays.some(m=>((m.flags??0)&1)!==0))return [];
  return [a.url];
 }));
}
export function messageParticleArtwork(message:DisplayMessage,mode:EmoteSafety){
 return selectArtwork(message.parts.slice(0,64).flatMap(p=>p.type==='emote'?[p.emote]:[]),mode);
}
export function signalParticleArtwork(signal:RichSocialSignal,mode:EmoteSafety){
 const parts=validateInlineParts(signal.quoteParts,signal.message?.text??'',240);
 // Inline projection strips effect flags. Do not use it for strict static-only
 // or layered art where the original complete composition is not known.
 if(mode==='static-only')return [];
 return selectArtwork((parts??[]).flatMap(p=>p.type==='emote'&&!p.art.overlays.length&&!p.art.modifiers.length?[p.art]:[]),mode);
}
