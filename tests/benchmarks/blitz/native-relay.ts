/** Narrow validation for the loopback relay's normalized presentation subset. */
import {normalizeLiveChannel,normalizeLivePlatform} from '../../../src/live-platform';
import type {OverlayLiveEvent} from '../../../src/live';
import {projectEmoteMetadata,type DisplayBadge,type DisplayMessage,type MessagePart,type EmoteArtwork} from '../../../src/chatbus';
import {allowsEmoteArtwork,type EmoteSafety} from '../../../src/emote-safety';
export const MAX_RELAY_PACKET=1024*1024;
const fail=():never=>{throw new Error('Invalid native relay packet or scope');};
const obj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:fail();
const str=(v:unknown,max=8192):string=>typeof v==='string'&&v.length<=max&&!v.includes('\0')&&Buffer.from(v).toString('utf8')===v?v:fail();
const nonempty=(v:unknown,max=512)=>{const s=str(v,max);return s?s:fail();};
const optional=(v:unknown,max=512)=>v===undefined?undefined:nonempty(v,max);
const list=(v:unknown,max:number):unknown[]=>Array.isArray(v)&&v.length<=max?v:fail();
function scope(s:unknown):string{
 const key=nonempty(s,140),parts=key.split(':');
 if(parts.length!==2)return fail();
 const [platform,channel]=parts;
 const normalized=normalizeLivePlatform(platform);
 if(!normalized||normalized!==platform||normalizeLiveChannel(channel,normalized)!==channel)return fail();
 return key;
}
function messageKey(raw:unknown):string{
 const id=nonempty(raw),parts=id.split(':',2);
 const prefix=scope(parts.join(':'));
 if(!id.startsWith(prefix+':')||id.length<=prefix.length+1)return fail();
 return id;
}
export function parseRelayScopes(input:string){
 const scopes=input.split(',').map(x=>scope(x.trim()));
 if(scopes.length>8||new Set(scopes).size!==scopes.length)return fail();
 return scopes;
}
function badge(raw:unknown):DisplayBadge{
 const b=obj(raw),name=str(b.name),url=b.url===undefined?undefined:str(b.url,8192);
 return {name,...(url!==undefined?{url}:{})};
}
export function parseNativeSafety(value='off'):EmoteSafety{
 if(value==='off'||value==='flagged'||value==='static-only')return value;
 return fail();
}
function part(raw:unknown,safety:EmoteSafety):MessagePart{
 const p=obj(raw);
 if(p.type==='emote'){
  const e=obj(p.emote);
  const base:EmoteArtwork={id:nonempty(e.id),code:str(e.code),url:str(e.url),overlays:[],modifiers:[]};
  const bits=typeof p.bits==='number'&&Number.isSafeInteger(p.bits)&&p.bits>0?p.bits:undefined;
  if(safety!=='off'){
   const layer=(raw:unknown)=>{
    const l=obj(raw),flags=typeof l.flags==='number'&&Number.isSafeInteger(l.flags)&&l.flags>=0?l.flags:undefined;
    if(l.flags!==undefined&&flags===undefined)return fail();
    // Only metadata influences policy: layer artwork URLs never enter this renderer.
    return {code:'',...projectEmoteMetadata(l),...(flags!==undefined?{flags}:{})};
   };
   const overlays=(e.overlays===undefined?[]:list(e.overlays,64)).map(x=>({...layer(x),url:''}));
   const modifiers=(e.modifiers===undefined?[]:list(e.modifiers,64)).map(x=>{const l=layer(x);return {...l,flags:l.flags??0};});
   if(!allowsEmoteArtwork({...base,...projectEmoteMetadata(e),overlays,modifiers},safety))
    return {type:'text',text:bits?'['+bits+' bits]':'[emote hidden]'};
  }
  return {type:'emote',emote:base};
 }
 if(p.type==='text'||p.type==='mention'||p.type==='media')return {type:'text',text:p.type==='media'&&safety==='static-only'?'[media hidden]':str(p.text)};
 return fail();
}
function message(raw:unknown,safety:EmoteSafety):DisplayMessage{
 const m=obj(raw),u=obj(m.user);
 const id=messageKey(m.id),sourceId=scope(m.sourceId);
 if(!id.startsWith(sourceId+':')||id.length<=sourceId.length+1||typeof m.timestamp!=='number'||!Number.isFinite(m.timestamp))return fail();
 const userId=optional(u.id),username=optional(u.username),color=u.color===undefined?undefined:str(u.color,32);
 return {id,sourceId,timestamp:m.timestamp,user:{name:str(u.name),...(userId?{id:userId}:{}),...(username?{username}:{}),...(color?{color}:{}),badges:list(u.badges,64).map(badge)},parts:list(m.parts,128).map(p=>part(p,safety))};
}
type Decoded={kind:'heartbeat'}|{kind:'ignore'}|{kind:'event';event:OverlayLiveEvent};
export function decodeRelayPacket(text:string,safety:EmoteSafety="off"):Decoded{
 if(Buffer.byteLength(text)>MAX_RELAY_PACKET)return fail();
 const p=obj(JSON.parse(text));
 if(p.type==='heartbeat')return p.version===1?{kind:'heartbeat'}:fail();
 if(p.type==='status'||p.type==='signal')return {kind:'ignore'};
 if(p.type!=='event')return fail();
 const e=obj(p.event);
 let event:OverlayLiveEvent;
 switch(e.type){
  case 'message':event={type:'message',message:message(e.message,safety),...(e.replay===true?{replay:true as const}:{})};break;
  case 'delete':event={type:'delete',messageId:messageKey(e.messageId)};break;
  case 'badges':event={type:'badges',messageId:messageKey(e.messageId),badges:list(e.badges,64).map(badge)};break;
  case 'identity':event={type:'identity',messageId:messageKey(e.messageId),...(e.badges===undefined?{}:{badges:list(e.badges,64).map(badge)})};break;
  case 'clear':event={type:'clear',...(e.sourceId===undefined?{}:{sourceId:scope(e.sourceId)})};break;
  case 'user-clear':{
   const userId=optional(e.userId),username=optional(e.username);
   if(!userId&&!username)return fail();
   event={type:'user-clear',...(e.sourceId===undefined?{}:{sourceId:scope(e.sourceId)}),...(userId?{userId}:{}),...(username?{username}:{})};break;
  }
  default:return fail();
 }
 return {kind:'event',event};
}
