import type {SocialSignalV1} from '@myrqyry/chatbus';
import {createEventBacking,widgetArrival,type WidgetMotion} from './event-appearance';
import {createPinnedState} from './pinned-state';
type Settings={enabled?:boolean;position?:'top'|'bottom'}&WidgetMotion;
export function createPinnedMessageWidget(root:HTMLElement,initial:Settings={}){
 let settings={...initial},disposed=false,timer:ReturnType<typeof setTimeout>|undefined;
 const state=createPinnedState(),cards=new Map<string,HTMLElement>();
 const surface=document.createElement('aside');surface.className='overlay-engagement overlay-pinned-messages';surface.dataset.position=settings.position??'top';root.append(surface);
 function refresh(){
  if(timer!==undefined)clearTimeout(timer);timer=undefined;
  const snapshot=state.snapshot(),keys=new Set(snapshot.map(([k])=>k));
  for(const [key,card] of cards)if(!settings.enabled||!keys.has(key)){card.remove();cards.delete(key);}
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
   const contentKey=JSON.stringify([p.messageId,p.username,p.text,p.pinnedBy]);
   if(card.dataset.pinContent===contentKey)continue;
   card.dataset.pinContent=contentKey;
   const heading=document.createElement('div');heading.className='engagement-heading';heading.textContent='Pinned message · '+e.signal.source.channelName;
   const name=document.createElement('div');name.className='engagement-title';name.textContent=p.username??'';
   const body=document.createElement('div');body.className='overlay-pin-text';body.textContent=p.text??'';
   card.replaceChildren(card.querySelector('.overlay-event-backing')!,heading,name,body);
   if(p.pinnedBy){const note=document.createElement('div');note.className='overlay-pin-by';note.textContent='Pinned by '+p.pinnedBy;card.append(note);}
  }
  if(!disposed&&Number.isFinite(next))timer=setTimeout(refresh,Math.max(1,next-Date.now()));
 }
 return {
  receive(s:SocialSignalV1){if(disposed||!state.receive(s))return false;refresh();return true;},
  configure(patch:Settings){if(disposed)return;settings={...settings,...patch};surface.dataset.position=settings.position??'top';refresh();},
  retainSources(sources:ReadonlySet<string>){state.retainSources(sources);refresh();},
  removeSource(key:string){state.removeSource(key);refresh();},
  clear(){state.clear();refresh();},
  dispose(){disposed=true;state.clear();refresh();surface.remove();}
 };
}
