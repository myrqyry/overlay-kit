/** Qualification-only adapter for already scoped, normalized OverlayLiveEvent streams.
 * No provider connection, timers, network, or replacement transport. */
import {createLiveReplayBuffer} from '../../../src/shared/live-replay';
import type {OverlayLiveEvent} from '../../../src/live';
import type {DisplayMessage,DisplayBadge,MessagePart} from '../../../src/chatbus';
import {renderSnapshot,type ArtworkLookup} from './snapshot';
import {parseNativePresentation,type NativePresentation} from './native-presentation';
export interface NativeSnapshot {revision:number;html:string;ids:string[];ordinary?:boolean;fence?:boolean}
const text=(s:string,n=512)=>[...s].slice(0,n).join('');
const bytes=(s:string)=>Buffer.byteLength(s);
const badge=(b:DisplayBadge):DisplayBadge=>({name:text(b.name),...(b.url&&b.url.length<=2048?{url:b.url}:{})});
// Copy only the presentation subset that this fixture can actually draw.
function bounded(m:DisplayMessage):DisplayMessage {
 const parts:MessagePart[]=m.parts.slice(0,8).map(p=>p.type==='emote'?{type:'emote',emote:{id:text(p.emote.id),code:text(p.emote.code),url:p.emote.url.length<=2048?p.emote.url:'',overlays:[],modifiers:[]}}:{type:'text',text:text(p.text)});
 return {id:m.id,sourceId:m.sourceId,timestamp:m.timestamp,user:{name:text(m.user.name),id:m.user.id,username:m.user.username,color:m.user.color?.slice(0,32),badges:m.user.badges.slice(0,1).map(badge)},parts};
}
export function createNativeEventAdapter(sourceIds:readonly string[],publish:(snapshot:NativeSnapshot)=>void,lookup?:ArtworkLookup,style:NativePresentation=parseNativePresentation(),rolling=false){
 const scopes=new Set(sourceIds);
 if(!scopes.size||scopes.size>8||sourceIds.length!==scopes.size||sourceIds.some(s=>!/^\w+:[^:\s]{1,128}$/.test(s)))throw new RangeError('Invalid native fixture scope');
 const buffer=createLiveReplayBuffer(style.rows);
 const rowBudget=Math.min(16000,Math.floor(64000/style.rows));
 let revision=0,epoch=0,disposed=false,lastHtml:string|undefined;
 const sealed=new Set<string>();
 const scopeOf=(id:string)=>{const scope=id.split(':',2).join(':');return scopes.has(scope)&&id.length>scope.length+1&&[...id].length<=512&&Buffer.from(id).toString('utf8')===id?scope:undefined;};
 const emit=(ordinary=false,fence=false)=>{const rows=buffer.snapshot().map(e=>e.message);let html=renderSnapshot(rows,lookup,style);if(bytes(html)>65536)html=renderSnapshot(rows,undefined,style);if(html===lastHtml&&!fence)return; if(bytes(html)>65536)throw new Error('native snapshot exceeded invariant');lastHtml=html;publish({revision:++revision,html,ids:rows.map(r=>r.id),...(ordinary?{ordinary:true}:{}),...(fence?{fence:true}:{})});};
 const clear=()=>{buffer.apply({type:'clear'});emit();};
 const apply=(event:OverlayLiveEvent)=>{
  let ordinary=false,fence=false;
  switch(event.type){
   case 'message':{
    const source=scopeOf(event.message.id);if(!source||event.message.sourceId!==source)return;
    if(event.replay&&sealed.has(source))return;if(!event.replay)sealed.add(source);
    if((event.message.user.id?.length??0)>512||(event.message.user.username?.length??0)>512)return;
    const message=bounded(event.message);if(bytes(renderSnapshot([message],undefined,style))>rowBudget)return;
    ordinary=rolling&&!event.replay&&!buffer.snapshot().some(e=>e.message.id===message.id);
    buffer.apply({type:'message',message});break;
   }
   case 'badges':case 'identity':case 'delete':{
    const source=scopeOf(event.messageId);if(!source)return;sealed.add(source);fence=rolling;
    if(event.type==='delete')buffer.apply(event);
    else if(event.badges!==undefined){
      const old=buffer.snapshot().find(e=>e.message.id===event.messageId)?.message;
      const badges=event.badges.slice(0,1).map(badge);
      if(old&&bytes(renderSnapshot([{...old,user:{...old.user,badges}}],undefined,style))<=rowBudget)buffer.apply({type:'badges',messageId:event.messageId,badges});
    }
    break;
   }
   case 'clear':case 'user-clear':{
    if(event.sourceId!==undefined&&!scopes.has(event.sourceId))return;
    if(event.sourceId)sealed.add(event.sourceId);else for(const scope of scopes)sealed.add(scope);
    fence=rolling;buffer.apply(event);break;
   }
  }
  emit(ordinary,fence);
 };
 return {refresh(){if(!disposed)emit();},open(){if(disposed)throw new Error('adapter disposed');const token=++epoch;sealed.clear();clear();return (event:OverlayLiveEvent)=>{if(!disposed&&epoch===token)apply(event);};},dispose(){if(disposed)return;disposed=true;epoch++;clear();}};
}
