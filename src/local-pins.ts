import type {OverlayLiveEvent} from './live';
import {normalizeLiveChannel,liveSourceKey,type LivePlatform} from './live-platform';
export interface LocalPin {
 messageId:string;username:string;userId?:string;text:string;channel:string;createdAt:number;deadline:number;
}
const platforms=new Set(['twitch','youtube','tiktok','kick']);
const bounded=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length>0&&v.length<=max;
const staff=new Set(['moderator','mod','lead_moderator','owner','broadcaster','streamer']);
export function parseLocalPin(event:OverlayLiveEvent){
 if(event.type!=='message'||event.replay)return null;
 const m=event.message,p=m.platform;
 if(!p||!platforms.has(p)||!bounded(m.id,256)||!bounded(m.user.username,64)||!Array.isArray(m.user.roles)||!m.user.roles.some(r=>typeof r==='string'&&staff.has(r.toLowerCase())))return null;
 // Mixed YouTube sources carry the selected video ID in sourceId, not
 // necessarily in channelName (which can be the broadcaster title).
 const channel=normalizeLiveChannel(m.sourceId?.startsWith(p+':')?m.sourceId.slice(p.length+1):m.channelName,p as LivePlatform);
 if(!channel)return null;
 const scope=liveSourceKey(p,channel);
 if(m.sourceId&&m.sourceId!==scope)return null;
 if(!m.parts.length||m.parts.length>32||m.parts[0]?.type!=='text')return null;
 const first=m.parts[0].text.trimStart();
 if(!/^!pin(?:\s|$)|^!unpin(?:\s|$)/i.test(first))return null;
 // Text and mention fragments only. Do not turn remote media into new pin
 // artwork or treat an emote's display code as command text.
 let raw='';
 for(const part of m.parts){
  if(part.type!=='text'&&part.type!=='mention')return null;
  if(typeof part.text!=='string'||raw.length+part.text.length>520)return null;
  raw+=part.text;
 }
 const command=raw.trim();
 const unpin=/^!unpin$/i.test(command);
 const body=/^!pin\s+([\s\S]+)$/i.exec(command)?.[1]?.trim();
 if(!unpin&&(!body||body.length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(body)))return null;
 return {scope,channel,unpin,text:body??'',messageId:m.id,username:m.user.username,userId:bounded(m.user.id,128)?m.user.id:undefined};
}
