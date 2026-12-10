import {nativeScope,parseNativeScope} from './native-chat-scope';
import {parseAudienceEnvelope} from './audience-envelope';
import type {ChatEvent,SocialSignalV1,NamePaint} from '@myrqyry/chatbus';
import {fromChatbusEvent,fromChatbusSignal,type OverlayLiveEvent} from './live';
import {projectNamePaint} from './chatbus';
import type {ViewerSource} from './channel-choice';
import type {WireLiveStatus} from './live-client';

/** A capability is placed in the page fragment, never in the hosted HTTP
 * request. Only the explicitly selected local Chatterino event endpoint is
 * accepted; no arbitrary redirects, provider tokens or network discovery. */
export function readChatterinoEndpoint(hash:string):string|null|undefined {
 const params=new URLSearchParams(hash.startsWith('#')?hash.slice(1):hash);
 if(!params.has('chatterino'))return undefined;
 const values=params.getAll('chatterino');
 if(values.length!==1||values[0]!.length>2048)return null;
 try{
  const url=new URL(values[0]!);
  if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||url.username||url.password||
     !url.port||Number(url.port)<1024||url.pathname!=='/events'||url.hash||
     url.searchParams.getAll('token').length!==1||! /^[a-f0-9]{64}$/.test(url.searchParams.get('token')??''))return null;
  const keys=[...url.searchParams.keys()];
  if(keys.some(k=>k!=='token'&&k!=='channels')||url.searchParams.getAll('channels').length>1)return null;
  if(url.searchParams.has('channels')){
   const scopes=url.searchParams.get('channels')!.split(',');
   if(scopes.length<2||scopes.length>8||new Set(scopes).size!==scopes.length||
      scopes.some(scope=>!parseNativeScope(scope)))return null;
  }
  return url.href;
 }catch{return null;}
}
const record=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const text=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length<=max;
const time=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const image=(v:unknown):v is string=>{
 if(!text(v,2048))return false;
 try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&!u.port&&
 (u.hostname==='d3aqoihi2n8ty8.cloudfront.net'&&u.pathname.startsWith('/actions/')||['yt3.ggpht.com','yt4.ggpht.com','yt3.googleusercontent.com'].includes(u.hostname)||['jtvnw.net','twitchcdn.net','7tv.app','7tv.io','betterttv.net','frankerfacez.com','kick.com','kickcdn.com','twimg.com','tiktokcdn.com','tiktokcdn-us.com','tiktokcdn-eu.com','byteoversea.com','ibytedtos.com','muscdn.com','byteimg.com']
 .some(s=>u.hostname===s||u.hostname.endsWith('.'+s)));}catch{return false;}
};
const paintColor=(v:unknown):boolean=>typeof v==='number'&&Number.isInteger(v)&&v>=-0x80000000&&v<=0xffffffff;
const finite=(v:unknown,min:number,max:number):boolean=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
function validNativePaint(v:unknown):boolean{
 const p=record(v);
 if(!p||p.provider!=='7tv'||!text(p.id,128)||!p.id||
    p.gradients!==undefined||p.text!==undefined||
    (p.color!==undefined&&!paintColor(p.color)))return false;
 if(p.layers!==undefined){
  if(p.function!==undefined||!Array.isArray(p.layers)||p.layers.length<1||p.layers.length>12||
    !p.layers.every(v=>{
      const layer=record(v);if(!layer||!finite(layer.opacity,0,1))return false;
      if(layer.kind==='solid')return paintColor(layer.color);
      if(layer.kind==='image')return image(layer.url)&&['7tv.app','7tv.io'].some(s=>{const h=new URL(String(layer.url)).hostname;return h===s||h.endsWith('.'+s);});
      if(layer.kind!=='linear'&&layer.kind!=='radial')return false;
      if(layer.kind==='linear'&&!finite(layer.angle,-3600,3600))return false;
      if(layer.kind==='radial'&&!['circle','ellipse'].includes(String(layer.shape)))return false;
      if(typeof layer.repeating!=='boolean'||!Array.isArray(layer.stops)||layer.stops.length<2||layer.stops.length>32)return false;
      let previous=-1,first=-1;
      for(const v of layer.stops){const stop=record(v);if(!stop||!finite(stop.at,0,1)||!paintColor(stop.color)||Number(stop.at)<previous)return false;
       if(first<0)first=Number(stop.at);previous=Number(stop.at);}
      return first<previous;
    }))return false;
 }else if(p.function==='URL'){
  if(!image(p.imageUrl))return false;
 }else if(p.function==='LINEAR_GRADIENT'||p.function==='RADIAL_GRADIENT'){
  if(!Array.isArray(p.stops)||p.stops.length<2||p.stops.length>20||
     !p.stops.every(v=>{const s=record(v);return !!s&&finite(s.at,-5,5)&&paintColor(s.color);}))return false;
  if(p.angle!==undefined&&!finite(p.angle,-3600,3600))return false;
 }else return false;
 return p.shadows===undefined||(Array.isArray(p.shadows)&&p.shadows.length<=6&&p.shadows.every(v=>{
  const s=record(v);return !!s&&finite(s.xOffset,-40,40)&&finite(s.yOffset,-40,40)&&finite(s.radius,0,40)&&paintColor(s.color);
 }));
}
const images=(v:unknown):boolean=>v===undefined||(Array.isArray(v)&&v.length<=8&&v.every(a=>image(record(a)?.url)));
const emote=(v:unknown):boolean=>{
 const a=record(v);return !!a&&text(a.id,2048)&&!!a.id&&text(a.code,256)&&!!a.code&&image(a.url)&&
 (a.modifierFlags===undefined||(a.provider==='ffz'&&time(a.modifierFlags)&&a.modifierFlags<=0xffffffff))&&
 (a.modifier===undefined||(a.provider==='ffz'&&['hidden','overlay'].includes(String(a.modifier))))&&
 images(a.images)&&(a.altUrls===undefined||(Array.isArray(a.altUrls)&&a.altUrls.length<=8&&a.altUrls.every(image)))&&typeof a.zeroWidth==='boolean'&&['twitch','kick','youtube','tiktok','7tv','bttv','ffz','emoji','custom'].includes(String(a.provider));
};
function validMessage(v:unknown,selection:ViewerSource):boolean{
 const m=record(v);if(!m||!text(m.id,256)||!m.id||m.platform!==selection.platform||
 m.channelName!==selection.channel||!time(m.timestamp)||!text(m.text,8192)||
 !Array.isArray(m.fragments)||m.fragments.length>512)return false;
 const u=record(m.user);if(!u||u.platform!==selection.platform||!text(u.username,100)||!u.username||
 (u.displayName!==undefined&&!text(u.displayName,100))||(u.id!==undefined&&!text(u.id,128)))return false;
 if(u.namePaint!==undefined&&!validNativePaint(u.namePaint))return false;
 if(u.badges!==undefined&&(!Array.isArray(u.badges)||u.badges.length>64||!u.badges.every(b=>{
  const a=record(b);return !!a&&text(a.id,2048)&&text(a.name,256)&&image(a.url)&&images(a.images)&&a.svgBody===undefined;
 })))return false;
 return m.fragments.every((v:unknown)=>{
  const f=record(v);if(!f||!text(f.text,8192))return false;
  if(f.gigantified!==undefined && (typeof f.gigantified!=='boolean'||f.type!=='emote'||
    selection.platform!=='twitch'||record(f.emote)?.provider!=='twitch'))return false;
  if(f.type==='text')return true;
  if(f.type==='media')return selection.platform==='twitch'&&f.mediaType==='gif'&&text(f.id,128)&&/^[A-Za-z0-9]+$/.test(f.id)&&f.url==='https://i.giphy.com/'+f.id+'.webp'&&(f.alt===undefined||text(f.alt,8192));
  if(f.type==='cheermote')return selection.platform==='twitch'&&time(f.bits)&&f.bits>0&&(f.emote===undefined||emote(f.emote));
  return f.type==='emote'&&emote(f.emote)&&Array.isArray(f.overlays)&&f.overlays.length<=32&&f.overlays.every(emote)&&
   Array.isArray(f.modifiers)&&f.modifiers.length<=32&&f.modifiers.every(emote);
 });
}
/** Same normalized Chatbus event projection used by direct and relay sources.
 * Scope all message and moderation IDs to the explicitly selected room. */
export function projectChatterinoEvent(data:string,selection:ViewerSource):
 {event:OverlayLiveEvent|null;signal:SocialSignalV1|null}|null{
 if(data.length>65536||nativeScope(selection)!==selection.platform+':'+selection.channel)return null;
 try{
  const value=record(JSON.parse(data));
  if(!value||value.platform!==selection.platform||value.channelName!==selection.channel||
     value.origin!=='live'||!time(value.timestamp))return null;
  const dataFields=record(value.data);
  const actor=record(value.user);
  if(value.user!==undefined&&(!actor||actor.platform!==selection.platform||!text(actor.username,100)||!actor.username))return null;
  const publicProvider=selection.platform==='youtube'||selection.platform==='tiktok';
  const paid=selection.platform==='youtube'&&value.type==='donation'&&dataFields?.kind==='super-chat'&&text(dataFields.formattedAmount,64)&&!!dataFields.formattedAmount;
  if(publicProvider&&!['message','donation','follow','message-delete','system'].includes(String(value.type)))return null;
  if(value.type==='message'||value.message!==undefined){
   if((!paid&&!['message','cheer','subscription'].includes(String(value.type)))||!validMessage(value.message,selection))return null;
   const message=record(value.message)!;
   const fragments=message.fragments as Record<string,unknown>[];
   const cheers=fragments.filter(f=>f.type==='cheermote');
   if(cheers.length&&(value.type!=='cheer'||!time(dataFields?.bits)||cheers.reduce((sum,f)=>sum+Number(f.bits),0)>dataFields.bits))return null;
  }else if(value.type==='subscription'){
   if(!dataFields||(!actor&&dataFields.anonymous!==true)||!['start','resub'].includes(String(dataFields.subscriptionPhase))||(dataFields.months!==undefined&&!time(dataFields.months)))return null;
  }else if(value.type==='gift-subscription'){
   if(!dataFields||(!actor&&dataFields.anonymous!==true)||dataFields.subscriptionPhase!=='gift'||!time(dataFields.count)||dataFields.count===0)return null;
  }else if(value.type==='raid'){
   if(!actor||!dataFields||!time(dataFields.count))return null;
  }else if(value.type==='stream-online'||value.type==='stream-offline'){
   if(!dataFields||(dataFields.streamId!==undefined&&!text(dataFields.streamId,128))||(dataFields.title!==undefined&&!text(dataFields.title,200))||(dataFields.startedAt!==undefined&&!text(dataFields.startedAt,64)))return null;
  }else if(value.type==='donation'){
   const gift=record(dataFields?.kickGift);
   if(!actor)return null;
   if(selection.platform==='youtube'){
    if(!['super-chat','super-sticker'].includes(String(dataFields?.kind))||!text(dataFields?.formattedAmount,64)||!dataFields.formattedAmount)return null;
   }else if(selection.platform==='tiktok'){
    if(!text(dataFields?.giftName,128)||!dataFields.giftName||!time(dataFields.count)||dataFields.count<1||dataFields.count>1000000)return null;
   }else if(selection.platform!=='kick'||!gift||!time(gift.amount)||gift.amount===0)return null;
  }else if(value.type==='follow'){
   if(selection.platform!=='tiktok'||!actor)return null;
  }else if(value.type==='reward-redemption'){
   const reward=record(dataFields?.reward);
   if(!actor||!reward||!text(reward.title,100)||!reward.title||
    (reward.cost!==undefined&&!time(reward.cost))||(dataFields?.bits!==undefined&&!time(dataFields.bits)))return null;
  }else if(value.type==='message-pin'){
   if(!dataFields||!text(dataFields.messageId,128)||!text(dataFields.text,500)||!text(dataFields.username,100)||(dataFields.expiresAtMs!==undefined&&!time(dataFields.expiresAtMs)))return null;
  }else if(value.type==='message-unpin'){
   if(!dataFields)return null;
  }else if(value.type==='room-state'){
   if(dataFields?.kind!=='chat-settings')return null;
  }else if(value.type==='message-delete'){
   const id=record(value.data)?.messageId;if(!text(id,256)||!id||id.startsWith('automod_'))return null;
  }else if(value.type==='user-timeout'||value.type==='user-ban'){
   const name=record(value.user)?.username;if(!text(name,100)||!name)return null;
  }else if(value.type==='system'){
   if(publicProvider&&!['chat-clear-user','overlay-clear'].includes(String(dataFields?.kind)))return null;
   if(dataFields?.kind==='chat-clear-user'){
    if(!publicProvider||!text(dataFields.targetUserId,128)||!dataFields.targetUserId||value.user!==undefined)return null;
   }else if(dataFields?.kind==='identity-update'){
    const id=dataFields.messageId;
    if(!text(id,256)||!id||id.startsWith('automod_')||value.message!==undefined||value.user!==undefined)return null;
    if(dataFields.namePaint===null)return {event:{type:'identity',messageId:selection.platform+':'+selection.channel+':'+id,namePaint:null},signal:null};
    if(!validNativePaint(dataFields.namePaint))return null;
    const paint=projectNamePaint(dataFields.namePaint as NamePaint);if(!paint)return null;
    return {event:{type:'identity',messageId:selection.platform+':'+selection.channel+':'+id,namePaint:paint},signal:null};
   }
   if(dataFields?.kind==='overlay-clear')return {event:{type:'clear',sourceId:selection.platform+':'+selection.channel},signal:null};
   if(!['chat-clear','chat-clear-user','host','user-unbanned'].includes(String(dataFields?.kind)))return null;
  }else return null;
  const raw=value as unknown as ChatEvent;
  let event=fromChatbusEvent(paid&&raw.message?{...raw,type:'message'}:raw);
  const key=selection.platform+':'+selection.channel;
  if(event?.type==='message')event={type:'message',message:{...event.message,id:key+':'+event.message.id,sourceId:key}};
  else if(event?.type==='delete')event={...event,messageId:key+':'+event.messageId};
  else if(event?.type==='clear'||event?.type==='user-clear')event={...event,sourceId:key};
  return {event,signal:fromChatbusSignal(raw).signal};
 }catch{return null;}
}
export function connectChatterinoSource(endpoint:string,selection:ViewerSource,
 onEvent:(event:OverlayLiveEvent)=>void,onStatus?: (status:WireLiveStatus)=>void,
 onSignal?:(signal:SocialSignalV1)=>void){
 const status=(state:WireLiveStatus['state'],error:string|null=null)=>onStatus?.({
  platform:selection.platform,channel:selection.channel,state,emotes:'idle',badges:'idle',error});
 let closed=false,connected=false;
 const safe=readChatterinoEndpoint('#chatterino='+encodeURIComponent(endpoint));
 const scope=nativeScope(selection);
 if(!safe||!scope||scope!==selection.platform+':'+selection.channel){
  status('error','Invalid native Chatterino source');return {dispose(){}};
 }
 status('connecting');
 let stream:EventSource;
 try{
  const scoped=new URL(safe);
  const grant=scoped.searchParams.get('channels');
  if(grant!==null&&!grant.split(',').includes(scope)){
   status('error','Channel is outside the native Chatterino grant');return {dispose(){}};
  }
  scoped.searchParams.set("channel",scope);stream=new EventSource(scoped.href);
 }catch{status('error','Could not open local Chatterino event stream');return {dispose(){}};}
 stream.onopen=()=>{if(!closed){connected=true;status('connected');}};
 stream.onmessage=(packet)=>{
  if(closed||typeof packet.data!=='string')return;
  const parsed=projectChatterinoEvent(packet.data,selection);
  if(!parsed)return;
  if(!connected){connected=true;status('connected');}
  if(parsed.event)onEvent(parsed.event);
  if(parsed.signal)onSignal?.(parsed.signal);
 };
 // Recovered chat is presentation-only: never re-run chat commands or
 // social alert automation for events from a disconnected interval.
 const replay=(packet:MessageEvent)=>{
  if(closed||typeof packet.data!=='string')return;
  const parsed=projectChatterinoEvent(packet.data,selection);
  if(parsed?.event?.type==='message')onEvent({...parsed.event,replay:true});
 };
 const gap=()=>{
  if(!closed)onEvent({type:'clear',sourceId:selection.platform+':'+selection.channel});
 };
 // State snapshots are observed provider evidence, not new broadcast
 // transitions. Keep them out of chat and live alert/command automation.
 const state=(packet:MessageEvent)=>{
  if(closed||typeof packet.data!=='string'||packet.data.length>4096)return;
  try{
   const raw=record(JSON.parse(packet.data));
   if(!raw||raw.platform!==selection.platform||raw.channelName!==selection.channel||
      raw.origin!=='live'||!time(raw.timestamp)||raw.message!==undefined||raw.user!==undefined)return;
   if(raw.type==='system'&&record(raw.data)?.kind==='state-invalidated'){
    onSignal?.({schemaVersion:1,producer:'chatbus',source:{platform:selection.platform,channelName:selection.channel,origin:'replay'},
      event:{type:'broadcast-state-reset',occurredAtMs:raw.timestamp,receivedAtMs:Date.now()}});
    return;
   }
   if(!['stream-online','stream-offline','room-state','message-pin','message-unpin'].includes(String(raw.type)))return;
   const parsed=projectChatterinoEvent(packet.data,selection);
   if(parsed?.signal&&!parsed.event)onSignal?.({...parsed.signal,source:{...parsed.signal.source,origin:'replay'}});
  }catch{/* malformed observation */}
 };
 const audience=(packet:MessageEvent)=>{
  if(closed||typeof packet.data!=='string')return;
  const envelope=parseAudienceEnvelope(packet.data,selection.platform+':'+selection.channel);
  if(envelope)onEvent({type:'audience',envelope});
 };
 stream.addEventListener('synapse-audience-v1',audience);
 stream.addEventListener('bridge-state',state);
 stream.addEventListener('bridge-replay',replay);
 stream.addEventListener('bridge-gap',gap);
 stream.onerror=()=>{if(!closed){connected=false;status('reconnecting','Waiting for the local Chatterino event stream');}};
 return {dispose(){if(closed)return;closed=true;stream.onopen=stream.onmessage=stream.onerror=null;stream.removeEventListener('bridge-replay',replay);stream.removeEventListener('bridge-gap',gap);stream.removeEventListener('bridge-state',state);stream.removeEventListener('synapse-audience-v1',audience);stream.close();}};
}
