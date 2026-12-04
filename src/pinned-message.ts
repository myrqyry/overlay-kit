import {widgetPresentation,type WidgetPresentation} from './widget-presentation';
import {renderEventInline} from './event-inline-artwork';
import type {EmojiService} from './emoji-service';
import {createWidgetCountdowns} from './widget-countdown';
import type {RichSocialSignal} from './event-inline-evidence';
import {createEventBacking,widgetArrival,type WidgetMotion} from './event-appearance';
import {createPinnedState} from './pinned-state';
type Settings={enabled?:boolean;inlineArtwork?:boolean;emojiService?:EmojiService;countdown?:boolean;position?:'top'|'bottom'}&WidgetMotion&WidgetPresentation;
export function createPinnedMessageWidget(root:HTMLElement,initial:Settings={}){
 let settings={...initial},disposed=false,timer:ReturnType<typeof setTimeout>|undefined;
 const countdowns=createWidgetCountdowns(root.ownerDocument),presentation=widgetPresentation(root.ownerDocument);
 const state=createPinnedState(),cards=new Map<string,HTMLElement>();
 const surface=document.createElement('aside');surface.className='overlay-engagement overlay-pinned-messages';surface.dataset.position=settings.position??'top';root.append(surface);
 function refresh(){
  if(timer!==undefined)clearTimeout(timer);timer=undefined;
  const snapshot=state.snapshot(),keys=new Set(snapshot.map(([k])=>k));
  for(const [key,card] of cards)if(!settings.enabled||!keys.has(key)){countdowns.remove(card);presentation.remove(card);card.remove();cards.delete(key);}
  let next=Infinity;
  for(const [key,e] of snapshot){
   next=Math.min(next,e.deadline);
   if(!settings.enabled)continue;
   const p=e.signal.pin!;
   let card=cards.get(key);
   if(!card){
    card=document.createElement('section');card.className='overlay-engagement-card overlay-event-material overlay-pin-card';card.dataset.messageBackground='theme';
    createEventBacking(card);widgetArrival(card,settings);surface.append(card);cards.set(key,card);
   }
   presentation.update(card,JSON.stringify([p.messageId,p.username,p.text,p.pinnedBy]),settings);
   const contentKey=JSON.stringify([p.messageId,p.username,p.text,p.pinnedBy,e.signal.pinParts,settings.inlineArtwork,settings.emojiService]);
   if(card.dataset.pinContent===contentKey){countdowns.update(card,settings.countdown?{start:e.signal.event.occurredAtMs,end:e.deadline,displayOnly:true,identity:p.messageId}:undefined);continue;}
   card.dataset.pinContent=contentKey;
   const heading=document.createElement('div');heading.className='engagement-heading';heading.textContent='Pinned message · '+e.signal.source.channelName;
   const name=document.createElement('div');name.className='engagement-title';name.textContent=p.username??'';
   const body=document.createElement('div');body.className='overlay-pin-text';renderEventInline(body,p.text??'',e.signal.pinParts,settings.inlineArtwork===true,settings.emojiService);
   card.replaceChildren(card.querySelector('.overlay-event-backing')!,heading,name,body);
   if(p.pinnedBy){const note=document.createElement('div');note.className='overlay-pin-by';note.textContent='Pinned by '+p.pinnedBy;card.append(note);}
   countdowns.update(card,settings.countdown?{start:e.signal.event.occurredAtMs,end:e.deadline,displayOnly:true,identity:p.messageId}:undefined);
  }
  if(!disposed&&Number.isFinite(next))timer=setTimeout(refresh,Math.max(1,next-Date.now()));
 }
 return {
  receive(s:RichSocialSignal){if(disposed||!state.receive(s))return false;refresh();return true;},
  configure(patch:Settings){if(disposed)return;settings={...settings,...patch};surface.dataset.position=settings.position??'top';refresh();},
  retainSources(sources:ReadonlySet<string>){state.retainSources(sources);refresh();},
  removeSource(key:string){state.removeSource(key);refresh();},
  clear(){state.clear();refresh();},
  dispose(){disposed=true;state.clear();refresh();surface.remove();}
 };
}
