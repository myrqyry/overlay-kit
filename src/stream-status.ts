import {widgetPresentation,type WidgetPresentation} from './widget-presentation';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {createEventBacking,widgetArrival,type WidgetMotion} from './event-appearance';
const clean=(v:unknown,n:number)=>typeof v==='string'?v.trim().slice(0,n):'';
/** Last provider-reported status, not a guarantee of continuous delivery. */
export function createStreamState(){
 const entries=new Map<string,SocialSignalV1>();
 return {
  receive(s:SocialSignalV1){
   const live=s?.stream?.live,time=s?.event?.occurredAtMs,channel=clean(s?.source?.channelName,64).toLowerCase();
   if(s?.schemaVersion!==1||s.producer!=='chatbus'||!['kick','twitch'].includes(s.source?.platform)||!channel||!Number.isSafeInteger(time)||time<0||typeof live!=='boolean'||s.event.type!==(live?'stream-online':'stream-offline'))return false;
   const key=s.source.platform+':'+channel,old=entries.get(key),id=clean(s.stream?.id,128);
   if(old&&(time<old.event.occurredAtMs||(!live&&old.stream?.live&&id&&old.stream.id&&id!==old.stream.id)))return false;
   const title=live?clean(s.stream?.title,200):'';
   entries.delete(key);entries.set(key,{schemaVersion:1,producer:'chatbus',source:{...s.source,channelName:channel},event:{...s.event},stream:{live,...(id?{id}:{}),...(title?{title}:{}),...(Number.isSafeInteger(s.stream?.startedAtMs)?{startedAtMs:s.stream!.startedAtMs}:{}),...(Number.isSafeInteger(s.stream?.endedAtMs)?{endedAtMs:s.stream!.endedAtMs}:{})}});
   while(entries.size>8)entries.delete(entries.keys().next().value!);
   return true;
  },
  snapshot:()=>[...entries.entries()],
  retainSources(sources:ReadonlySet<string>){for(const key of entries.keys())if(!sources.has(key))entries.delete(key);},
  removeSource(key:string){entries.delete(key);},
  clear(){entries.clear();}
 };
}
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
