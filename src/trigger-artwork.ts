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


/** Ephemeral artwork from the currently connected preview rooms, independent
 * of configured command rules. No chat text, user identity or storage. */
export function createConnectedTriggerArtwork(){
 const rooms=new Set<string>();
 const recent=new Map<string,EmoteArtwork[]>();
 return {
  connected:()=>rooms.size>0,
  sync(keys:Iterable<string>){
   const next=new Set(keys);
   const changed=next.size!==rooms.size||[...next].some(k=>!rooms.has(k));
   if(!changed)return false;
   for(const key of recent.keys())if(!next.has(key))recent.delete(key);
   rooms.clear();for(const key of next)rooms.add(key);
   return true;
  },
  observe(room:string|null,message:DisplayMessage,mode:EmoteSafety){
   if(!room||!rooms.has(room))return;
   const eligible=new Set(messageParticleArtwork(message,mode));
   if(!eligible.size)return;
   const latest=new Map<string,EmoteArtwork>();
   for(const part of message.parts.slice(0,64)){
    if(part.type!=='emote')continue;
    const url=particleImageUrl(part.emote.url);
    if(!url||!eligible.has(url)||latest.has(url))continue;
    // Duplicate URLs may carry different safety metadata.
    if(!messageParticleArtwork({...message,parts:[part]},mode).length)continue;
    latest.set(url,part.emote);
   }
   for(const art of recent.get(room)??[]){const url=particleImageUrl(art.url);if(url&&latest.size<4&&!latest.has(url))latest.set(url,art);}
   recent.delete(room);recent.set(room,[...latest.values()].slice(0,4));
   if(recent.size>16)recent.delete(recent.keys().next().value!);
  },
  artwork(mode:EmoteSafety){
   const choices=new Map<string,EmoteArtwork>();
   for(const arts of [...recent.values()].reverse()){
    for(const art of arts){
     const urls=selectArtwork([art],mode);
     if(urls[0]&&!choices.has(urls[0]))choices.set(urls[0],art);
     if(choices.size>=4)return [...choices.values()];
    }
   }
   return [...choices.values()];
  },
  clear(){recent.clear();},
 };
}
