import {createWidgetCountdowns} from './widget-countdown';
import {createEventBacking,widgetArrival,widgetCompletion,type WidgetMotion} from './event-appearance';
import type {SocialSignalV1} from '@myrqyry/chatbus';
type Train=NonNullable<SocialSignalV1['hypeTrain']>;
type Entry={train:Train;time:number;start:number;deadline:number;channel:string;card?:HTMLElement};
type Settings={enabled?:boolean;countdown?:boolean;position?:'top'|'bottom'}&WidgetMotion;
const validCount=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const safe=(v:unknown,max:number)=>typeof v==='string'?v.trim().slice(0,max):'';
const MAX_CHANNELS=4,MAX_TERMINALS=64,END_MS=5000,FALLBACK_MS=300000;
export function createHypeTrainWidget(root:HTMLElement,options:Settings={}){
  let enabled=options.enabled===true,disposed=false,visual={...options};
  const surface=document.createElement('aside');surface.className='overlay-hype-trains';
  surface.dataset.position=options.position??'top';root.append(surface);
  const countdowns=createWidgetCountdowns(root.ownerDocument);
  const entries=new Map<string,Entry>(),terminal=new Set<string>();
  let timer:ReturnType<typeof setTimeout>|undefined;
  function remember(key:string){terminal.add(key);while(terminal.size>MAX_TERMINALS)terminal.delete(terminal.values().next().value!);}
  function remove(key:string){const e=entries.get(key);countdowns.remove(e?.card);e?.card?.remove();entries.delete(key);}
  function render(e:Entry){
    if(!enabled){countdowns.remove(e.card);e.card?.remove();e.card=undefined;return;}
    if(!e.card){
      const card=document.createElement('section');card.className='overlay-hype-train-card overlay-event-material';card.dataset.messageBackground='theme';widgetArrival(card,visual);
      for(const cls of ['heading','level','detail']){const el=document.createElement('div');el.className='overlay-hype-'+cls;card.append(el);}
      createEventBacking(card);surface.append(card);e.card=card;
    }
    const card=e.card,t=e.train;
    if(t.phase==='end'&&card.dataset.phase!=='end')widgetCompletion(card,visual);
    card.dataset.phase=t.phase;
    card.querySelector('.overlay-hype-heading')!.textContent=(t.phase==='end'?'Hype Train complete':'Hype Train')+(e.channel?' · '+e.channel:'');
    card.querySelector('.overlay-hype-level')!.textContent='Level '+t.level;
    const determinate=t.phase!=='end'&&validCount(t.progress)&&validCount(t.goal)&&t.goal>0;
    card.querySelector('.overlay-hype-detail')!.textContent=determinate?t.progress+' / '+t.goal+' points':t.total+' total points';
    let bar=card.querySelector('progress');
    if(determinate){if(!bar){bar=document.createElement('progress');bar.setAttribute('aria-label','Hype Train level progress');card.append(bar);}bar.max=t.goal!;bar.value=Math.min(t.progress!,t.goal!);}
    else bar?.remove();
    countdowns.update(card,visual.countdown&&t.phase!=='end'&&validCount(t.expiresAtMs)?{start:e.start,end:t.expiresAtMs}:undefined);
  }
  function schedule(){
    if(timer!==undefined)clearTimeout(timer);timer=undefined;
    const now=Date.now();let earliest=Infinity;
    for(const [key,e] of entries){
      if(e.deadline<=now){remember(key+':'+e.train.id);remove(key);}
      else earliest=Math.min(earliest,e.deadline);
    }
    if(!disposed&&Number.isFinite(earliest))timer=setTimeout(schedule,Math.min(2147483647,earliest-now));
  }
  return {
    receive(signal:SocialSignalV1){
      if(disposed||signal?.schemaVersion!==1||signal.producer!=='chatbus'||signal.source?.platform!=='twitch'||signal.event?.type!=='hype-train')return false;
      const t=signal.hypeTrain,time=signal.event.occurredAtMs;
      if(!t||!safe(t.id,128)||!['begin','progress','end'].includes(t.phase)||!validCount(t.level)||t.level<1||!validCount(t.total)||!validCount(time))return false;
      const key=safe(signal.source.channelId??signal.source.channelName,128);if(!key)return false;
      const id=safe(t.id,128),terminalKey=key+':'+id,old=entries.get(key),now=Date.now();
      if(terminal.has(terminalKey)||(old&&time<old.time)||(old?.train.id===id&&(old.train.phase==='end'||(time===old.time&&t.phase===old.train.phase&&t.level===old.train.level&&t.progress===old.train.progress&&t.expiresAtMs===old.train.expiresAtMs))))return false;
      const deadline=t.phase==='end'?now+END_MS:validCount(t.expiresAtMs)?t.expiresAtMs:now+FALLBACK_MS;
      if(deadline<=now){remember(terminalKey);return false;}
      if(old&&old.train.id!==id){remember(key+':'+old.train.id);remove(key);}
      if(t.phase==='end')remember(terminalKey);
      if(!entries.has(key)&&entries.size>=MAX_CHANNELS){const first=entries.keys().next().value!;remember(first+':'+entries.get(first)!.train.id);remove(first);}
      const entry=entries.get(key)??{train:t,time,start:time,deadline,channel:''};
      entry.train={...t,id};entry.time=time;entry.deadline=deadline;entry.channel=safe(signal.source.channelName,48)||key;
      entries.set(key,entry);render(entry);schedule();return true;
    },
    configure(patch:Settings){if(disposed)return;visual={...visual,...patch};if(patch.enabled!==undefined)enabled=patch.enabled;if(patch.position)surface.dataset.position=patch.position;schedule();for(const e of entries.values())render(e);},
    removeChannel(channel:string,channelId?:string){for(const [key,e] of entries)if(e.channel.toLowerCase()===channel.toLowerCase()||key===channelId)remove(key);for(const key of terminal)if(key.startsWith((channelId??channel)+':'))terminal.delete(key);schedule();},
    retainChannels(channels:ReadonlySet<string>){for(const [key,e] of entries)if(!channels.has(e.channel.toLowerCase()))remove(key);schedule();},
    clear(){if(timer!==undefined)clearTimeout(timer);timer=undefined;for(const key of entries.keys())remove(key);terminal.clear();},
    dispose(){if(disposed)return;disposed=true;this.clear();surface.remove();},
  };
}
