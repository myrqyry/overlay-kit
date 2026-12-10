import type {OverlayLiveEvent} from './live';
import {widgetPresentation,type WidgetPresentation} from './widget-presentation';
import {renderEventInline} from './event-inline-artwork';
import type {EmojiService} from './emoji-service';
import {createWidgetCountdowns} from './widget-countdown';
import type {RichSocialSignal} from './event-inline-evidence';
import {createEventBacking,widgetArrival,type WidgetMotion} from './event-appearance';
import {createPinnedState} from './pinned-state';
type Settings={enabled?:boolean;localCommands?:boolean;inlineArtwork?:boolean;emojiService?:EmojiService;countdown?:boolean;position?:'top'|'bottom'}&WidgetMotion&WidgetPresentation;
export function createPinnedMessageWidget(root:HTMLElement,initial:Settings={}){
 let settings={...initial},disposed=false,timer:ReturnType<typeof setTimeout>|undefined;
 const countdowns=createWidgetCountdowns(root.ownerDocument),presentation=widgetPresentation(root.ownerDocument);
 const state=createPinnedState(),cards=new Map<string,HTMLElement>();
 const surface=document.createElement('aside');surface.className='overlay-engagement overlay-pinned-messages';surface.dataset.position=settings.position??'top';root.append(surface);
 function refresh(){
  if(timer!==undefined)clearTimeout(timer);timer=undefined;
  const native=state.snapshot().map(([key,e])=>({key,deadline:e.deadline,createdAt:e.signal.event.occurredAtMs,channel:e.signal.source.channelName,p:e.signal.pin!,parts:e.signal.pinParts,local:false}));
  const local=state.localSnapshot().map(([key,e])=>({key,deadline:e.deadline,createdAt:e.createdAt,channel:e.channel,p:{messageId:e.messageId,username:e.username,text:e.text,pinnedBy:undefined},parts:undefined,local:true}));
  const snapshot=[...native,...local],keys=new Set(snapshot.map(e=>e.key));
  for(const [key,card] of cards)if(!settings.enabled||!keys.has(key)){countdowns.remove(card);presentation.remove(card);card.remove();cards.delete(key);}
  let next=Infinity;
  for(const e of snapshot){
   const key=e.key;
   next=Math.min(next,e.deadline);
   if(!settings.enabled)continue;
   const p=e.p;
   let card=cards.get(key);
   if(!card){
    card=document.createElement('section');card.className='overlay-engagement-card overlay-event-material overlay-pin-card';card.dataset.messageBackground='theme';
    createEventBacking(card);widgetArrival(card,settings);surface.append(card);cards.set(key,card);
   }
   presentation.update(card,JSON.stringify([e.local,p.messageId,p.username,p.text,p.pinnedBy]),settings);
   const contentKey=JSON.stringify([e.local,p.messageId,p.username,p.text,p.pinnedBy,e.parts,settings.inlineArtwork,settings.emojiService]);
   if(card.dataset.pinContent===contentKey){countdowns.update(card,settings.countdown?{start:e.createdAt,end:e.deadline,displayOnly:true,identity:p.messageId}:undefined);continue;}
   card.dataset.pinContent=contentKey;
   const heading=document.createElement('div');heading.className='engagement-heading';heading.textContent=(e.local?'Local pin · ':'Pinned message · ')+e.channel;
   const name=document.createElement('div');name.className='engagement-title';name.textContent=p.username??'';
   const body=document.createElement('div');body.className='overlay-pin-text';renderEventInline(body,p.text??'',e.parts,settings.inlineArtwork===true,settings.emojiService);
   card.replaceChildren(card.querySelector('.overlay-event-backing')!,heading,name,body);
   if(p.pinnedBy){const note=document.createElement('div');note.className='overlay-pin-by';note.textContent='Pinned by '+p.pinnedBy;card.append(note);}
   countdowns.update(card,settings.countdown?{start:e.createdAt,end:e.deadline,displayOnly:true,identity:p.messageId}:undefined);
  }
  if(!disposed&&Number.isFinite(next))timer=setTimeout(refresh,Math.max(1,next-Date.now()));
 }
 return {
  receive(s:RichSocialSignal){if(disposed||!state.receive(s))return false;refresh();return true;},
  observeLocal(event:OverlayLiveEvent){if(disposed||!settings.enabled||!settings.localCommands||!state.receiveLocal(event))return false;refresh();return true;},
  configure(patch:Settings){if(disposed)return;settings={...settings,...patch};if(!settings.enabled||!settings.localCommands)state.clearLocal();surface.dataset.position=settings.position??'top';refresh();},
  clearLocal(){state.clearLocal();refresh();},
  removeLocalSource(key:string){if(state.removeLocalSource(key))refresh();},
  retainLocalSources(sources:ReadonlySet<string>){if(state.retainLocalSources(sources))refresh();},
  retainSources(sources:ReadonlySet<string>){state.retainSources(sources);refresh();},
  removeSource(key:string){state.removeSource(key);refresh();},
  clear(){state.clear();refresh();},
  dispose(){disposed=true;state.clear();refresh();surface.remove();}
 };
}
