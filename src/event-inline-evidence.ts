import type {SocialSignalV1,ChatMessage} from '@myrqyry/chatbus';
import {projectEmoteMetadata,type EmoteArtwork} from './chatbus';

export type InlinePart={type:'text';text:string}|{type:'emote';text:string;art:EmoteArtwork};
export type RichSocialSignal=SocialSignalV1&{quoteParts?:InlinePart[];pinParts?:InlinePart[]};
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
function url(v:unknown):string|undefined{
 if(typeof v!=='string'||v.length>2048)return;
 try{const u=new URL(v);if((u.protocol==='https:'||u.protocol==='http:')&&!u.username&&!u.password)return u.href;}catch{}
}
const bounded=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length>0&&v.length<=max;
function artwork(value:unknown):EmoteArtwork|undefined{
 const a=record(value),src=url(a.url);
 if(!src||!bounded(a.id,128)||!bounded(a.code,128))return;
 // Inline cards deliberately omit animated FFZ transformations. Preserve
 // known content tags, including those on any explicit visible layers.
 const layers=Array.isArray(a.overlays)?a.overlays:[],mods=Array.isArray(a.modifiers)?a.modifiers:[];
 if(layers.length>2||mods.length>4)return;
 const overlays:EmoteArtwork['overlays']=[],modifiers:EmoteArtwork['modifiers']=[];
 for(const item of layers){
  const l=record(item),src=url(l.url);
  const flags=l.flags??l.modifierFlags;
  if(typeof flags==='number'&&Number.isSafeInteger(flags)&&(flags&1)!==0)continue;
  if(!src||!bounded(l.code,128))return;
  overlays.push({code:l.code,url:src,...projectEmoteMetadata(l)});
 }
 for(const item of mods){
  const m=record(item);if(!bounded(m.code,128))return;
  modifiers.push({code:m.code,flags:0,...projectEmoteMetadata(m)});
 }
 return {id:a.id,code:a.code,url:src,overlays,modifiers,...(bounded(a.provider,32)?{provider:a.provider}:{}),...projectEmoteMetadata(a)};
}
/** Revalidate at each trust boundary, require exact text correspondence.
 * Invalid art becomes text, not a partially reconstructed or guessed emote. */
export function validateInlineParts(value:unknown,text:string,max=500):InlinePart[]|undefined{
 if(!bounded(text,max)||!Array.isArray(value)||!value.length||value.length>32)return;
 let joined='',images=0;
 const parts:InlinePart[]=[];
 for(const item of value){
  const p=record(item);
  if((p.type!=='text'&&p.type!=='emote')||typeof p.text!=='string'||joined.length+p.text.length>max)return;
  joined+=p.text;
  const art=p.type==='emote'&&images<12?artwork(p.art):undefined;
  if(art){images++;parts.push({type:'emote',text:p.text,art});}
  else parts.push({type:'text',text:p.text});
 }
 return joined===text&&images?parts:undefined;
}
export function projectInlineParts(message:ChatMessage,text:string,max=500):InlinePart[]|undefined{
 if(!bounded(text,max)||message.text!==text||!Array.isArray(message.fragments)||message.fragments.length>32)return;
 const parts=message.fragments.map(fragment=>{
  if((fragment.type==='emote'||fragment.type==='cheermote')&&fragment.emote){
   const overlays=fragment.type==='emote'?fragment.overlays:[],modifiers=fragment.type==='emote'?fragment.modifiers:[];
   return {type:'emote',text:fragment.text,art:{...fragment.emote,overlays,modifiers}};
  }
  return {type:'text',text:fragment.text};
 });
 return validateInlineParts(parts,text,max);
}

/** Per-connection cache of emote-bearing evidence only, never general chat
 * history. Exact room, message ID, sender and text must all agree. */
export function createPinInlineEvidence(now=()=>performance.now()){
 type Entry={parts:InlinePart[];text:string;username:string;userId?:string;expires:number;room:string;id:string};
 const entries=new Map<string,Entry>();
 const room=(platform:unknown,channel:unknown)=>bounded(platform,24)&&bounded(channel,64)?JSON.stringify([platform,channel.toLowerCase()]):'';
 const key=(room:string,id:string)=>JSON.stringify([room,id]);
 return {
  observe(event:import('@myrqyry/chatbus').ChatEvent){
   const m=event.message,data=record(event.data),scope=room(event.platform,event.channelName??m?.channelName);
   if(event.type==='message-delete'&&scope&&bounded(data.messageId,128))entries.delete(key(scope,data.messageId));
   if(event.type==='system'&&data.kind==='chat-clear'){entries.clear();return;}
   if(event.type==='user-ban'||event.type==='user-timeout'||event.type==='system'&&data.kind==='chat-clear-user'){
    const id=event.user?.id??data.targetUserId,name=event.user?.username??data.targetUsername;
    for(const [k,e] of entries)if(e.room===scope&&(bounded(id,128)&&e.userId===id||bounded(name,64)&&e.username===name.toLowerCase()))entries.delete(k);
    return;
   }
   if(event.type!=='message'||event.origin==='replay'||event.origin==='test'||!m||!scope||m.platform!==event.platform||(m.channelName!==undefined&&room(m.platform,m.channelName)!==scope)||!bounded(m.id,128)||!bounded(m.user.username,64))return;
   const parts=projectInlineParts(m,m.text,500);if(!parts)return;
   const time=now();for(const [k,e] of entries)if(e.expires<=time)entries.delete(k);
   const k=key(scope,m.id);
   entries.delete(k);
   if(entries.size>=64)entries.delete(entries.keys().next().value!);
   entries.set(k,{parts,text:m.text,username:m.user.username.toLowerCase(),userId:m.user.id,room:scope,id:m.id,expires:time+120000});
  },
  enrich(signal:RichSocialSignal):RichSocialSignal{
   const p=signal.pin,scope=room(signal.source.platform,signal.source.channelName);
   if(signal.pinParts||p?.phase!=='set'||!scope||!bounded(p.messageId,128)||!bounded(p.username,64))return signal;
   const k=key(scope,p.messageId),e=entries.get(k);if(!e)return signal;
   if(e.expires<=now()){entries.delete(k);return signal;}
   if(e.username!==p.username.toLowerCase()||e.text!==p.text)return signal;
   return {...signal,pinParts:e.parts};
  },
  clear(){entries.clear();},
 };
}
