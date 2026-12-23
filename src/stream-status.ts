import {widgetPresentation,type WidgetPresentation} from './widget-presentation';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {createEventBacking,widgetArrival,type WidgetMotion} from './event-appearance';
import {createStreamState} from './stream-state';
export {createStreamState};
type Settings={enabled?:boolean;position?:'top'|'bottom'}&WidgetMotion&WidgetPresentation;
export function createStreamStatusWidget(root:HTMLElement,initial:Settings={}){
 let settings={...initial},disposed=false;
 const presentation=widgetPresentation(root.ownerDocument);
 const state=createStreamState(),cards=new Map<string,HTMLElement>();
 const surface=document.createElement('aside');surface.className='overlay-engagement overlay-stream-status';surface.dataset.position=settings.position??'top';root.append(surface);
 function render(){
  const rows=state.snapshot(),keys=new Set(rows.map(([key])=>key));
  for(const [key,card] of cards)if(!settings.enabled||!keys.has(key)){presentation.remove(card);card.remove();cards.delete(key);}
  if(!settings.enabled)return;
  for(const [key,s] of rows){
   let card=cards.get(key);
   if(!card){
    card=document.createElement('section');card.className='overlay-engagement-card overlay-event-material overlay-stream-card';card.dataset.messageBackground='theme';
    createEventBacking(card);widgetArrival(card,settings);surface.append(card);cards.set(key,card);
   }
   presentation.update(card,JSON.stringify([s.stream!.id,s.stream!.live,s.stream!.title]),settings);
   const live=s.stream!.live;card.dataset.live=String(live);
   const heading=document.createElement('div');heading.className='engagement-heading';heading.textContent='Last reported · '+s.source.platform+' · '+s.source.channelName;
   const status=document.createElement('div');status.className='overlay-stream-label';const marker=document.createElement('span');marker.className='overlay-stream-marker';marker.dataset.shape=live?'circle':'square';marker.setAttribute('aria-hidden','true');
   status.append(marker,document.createTextNode(live?'Live':'Offline'));
   card.replaceChildren(card.querySelector('.overlay-event-backing')!,heading,status);
   if(s.stream?.title){const title=document.createElement('div');title.className='overlay-stream-title';title.textContent=s.stream.title;card.append(title);}
  }
 }
 return {
  receive(s:SocialSignalV1){if(disposed||!state.receive(s))return false;render();return true;},
  configure(patch:Settings){if(disposed)return;settings={...settings,...patch};surface.dataset.position=settings.position??'top';render();},
  retainSources(sources:ReadonlySet<string>){state.retainSources(sources);render();},
  removeSource(key:string){state.removeSource(key);render();},
  clear(){state.clear();render();},
  dispose(){disposed=true;state.clear();render();surface.remove();}
 };
}
