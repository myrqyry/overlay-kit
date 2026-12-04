import {widgetPresentation,type WidgetPresentation} from './widget-presentation';
import {createWidgetCountdowns} from './widget-countdown';
import {liveSourceKey} from './live-platform';
import {createEventBacking,widgetArrival,widgetCompletion,type WidgetMotion} from './event-appearance';
import {formatMoneyEvidence,type EngagementEvidence,type SocialSignalV1,type MoneyEvidence} from '@myrqyry/chatbus';
type Kind=EngagementEvidence['kind'];
type Settings=Partial<Record<Kind,boolean>>&{position?:'top'|'bottom';countdown?:boolean;onAnnouncement?:(text:string)=>void}&WidgetMotion&WidgetPresentation;
type Entry={value:EngagementEvidence;time:number;start:number;deadline:number;channel:string;platform:string;card?:HTMLElement};
const kinds=['poll','prediction','goal','charity'] as const;
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const safe=(v:unknown,n:number)=>typeof v==='string'?v.trim().slice(0,n):'';
const labels={poll:'Poll',prediction:'Prediction',goal:'Creator goal',charity:'Charity campaign'};
export function createEngagementWidget(root:HTMLElement,options:Settings={}){
 let settings={...options},disposed=false;
 const surface=document.createElement('aside');surface.className='overlay-engagement';surface.dataset.position=options.position??'bottom';root.append(surface);
 const countdowns=createWidgetCountdowns(root.ownerDocument),presentation=widgetPresentation(root.ownerDocument);
 const entries=new Map<string,Entry>(),retired=new Map<string,number>();
 let timer:ReturnType<typeof setTimeout>|undefined;
 function remember(key:string,time:number){retired.set(key,time);while(retired.size>128)retired.delete(retired.keys().next().value!);}
 function remove(key:string,retire=true){const e=entries.get(key);if(!e)return;if(retire)remember(JSON.stringify([key,e.value.id]),e.time);countdowns.remove(e.card);presentation.remove(e.card);e.card?.remove();entries.delete(key);}
 function render(e:Entry){
  const v=e.value;
  if(!settings[v.kind]){countdowns.remove(e.card);presentation.remove(e.card);e.card?.remove();e.card=undefined;return;}
  if(!e.card){e.card=document.createElement('section');e.card.className='overlay-engagement-card overlay-event-material';e.card.dataset.messageBackground='theme';widgetArrival(e.card,settings);surface.append(e.card);}
  const card=e.card;card.dataset.kind=v.kind;if(v.phase==='end'&&card.dataset.phase!=='end')widgetCompletion(card,settings);card.dataset.phase=v.phase;
  if(v.kind==='goal'||v.kind==='charity')presentation.update(card,JSON.stringify([v.id,v.phase,v.title,v.goalType,v.current,v.target,v.currentMoney,v.targetMoney,v.achieved,v.status]),settings,v.phase==='end');
  const heading=document.createElement('div');heading.className='engagement-heading';
  const phase=v.phase==='end'?(v.kind==='goal'&&v.achieved===true?'Achieved':v.kind==='goal'&&v.achieved===false?'Ended':v.status||'Ended'):v.phase==='lock'?'Locked':'Active';
  heading.textContent=labels[v.kind]+' · '+phase.charAt(0).toUpperCase()+phase.slice(1)+(e.channel?' · '+e.channel:'');
  const title=document.createElement('div');title.className='engagement-title';title.textContent=safe(v.title,160)||safe(v.goalType,48).replace(/_/g,' ')||labels[v.kind];
  const backing=card.querySelector<HTMLElement>('.overlay-event-backing')??createEventBacking(card);
  card.replaceChildren(backing,heading,title);
  const bar=(parent:HTMLElement,value:number,max:number,label:string)=>{const p=document.createElement('progress');p.max=max;p.value=Math.min(value,max);p.setAttribute('aria-label',label);parent.append(p);};
  if(v.kind==='charity'){
   const valid=(m:MoneyEvidence|undefined):m is MoneyEvidence=>!!m&&count(m.value)&&count(m.decimalPlaces)&&m.decimalPlaces<=9&&typeof m.currency==='string'&&/^[A-Z]{3}$/.test(m.currency);
   const current=valid(v.currentMoney)?v.currentMoney:undefined,target=valid(v.targetMoney)?v.targetMoney:undefined;
   const format=(m:MoneyEvidence)=>formatMoneyEvidence(m)+' '+m.currency;
   if(current||target){
    const detail=document.createElement('div');detail.className='engagement-amount';detail.textContent=[current?format(current):'Unknown raised',target?format(target):'Unknown target'].join(' / ');card.append(detail);
    if(current&&target&&current.currency===target.currency&&target.value>0)bar(card,current.value/10**current.decimalPlaces,target.value/10**target.decimalPlaces,'Charity campaign progress');
   }
   return;
  }
  if(v.kind==='goal'){
   if(count(v.current)&&count(v.target)&&v.target>0){const detail=document.createElement('div');detail.className='engagement-amount';detail.textContent=v.current+' / '+v.target;card.append(detail);bar(card,v.current,v.target,'Goal progress');}
   return;
  }
  const rows=Array.isArray(v.choices)?v.choices.slice(0,10).filter(r=>r&&safe(r.id,128)&&safe(r.title,100)):[];
  const metric=(r:typeof rows[number])=>v.kind==='poll'?r.votes:r.points;
  const total=rows.every(r=>count(metric(r)))?rows.reduce((sum,r)=>sum+metric(r)!,0):0;
  for(const row of rows){
   const item=document.createElement('div');item.className='engagement-choice';
   if(v.kind==='prediction'&&v.phase==='end'&&v.status==='resolved'&&v.winnerId===row.id)item.dataset.winner='true';
   const text=document.createElement('div');text.className='engagement-choice-label';
   const value=metric(row);
   text.textContent=safe(row.title,100)+(count(value)?' · '+value+(v.kind==='poll'?' votes':' points'):'')+(v.kind==='prediction'&&count(row.users)?' · '+row.users+' participants':'')+(item.dataset.winner?' · Winner':'');
   if(item.dataset.winner){const mark=document.createElement('span');mark.className='engagement-winner-mark';mark.setAttribute('aria-hidden','true');text.prepend(mark);}
   item.append(text);if(total>0&&count(value))bar(item,value,total,safe(row.title,100));card.append(item);
  }
  countdowns.update(card,settings.countdown&&v.phase!=='end'&&v.phase!=='lock'&&count(v.expiresAtMs)?{start:e.start,end:v.expiresAtMs}:undefined);
 }
 function schedule(){
  if(timer!==undefined)clearTimeout(timer);timer=undefined;
  let next=Infinity;const now=Date.now();
  for(const [key,e] of entries){if(e.deadline<=now)remove(key);else next=Math.min(next,e.deadline);}
  if(!disposed&&Number.isFinite(next))timer=setTimeout(schedule,Math.min(2147483647,next-now));
 }
 return {
  receive(signal:SocialSignalV1){
   const v=signal?.engagement,time=signal?.event?.occurredAtMs;
   if(disposed||signal?.schemaVersion!==1||signal.producer!=='chatbus'||!(signal.source?.platform==='twitch'||(signal.source?.platform==='kick'||signal.source?.platform==='youtube')&&v?.kind==='poll')||!v||!kinds.includes(v.kind)||signal.event.type!==v.kind||!safe(v.id,128)||!count(time)||!['begin','progress','lock','end'].includes(v.phase)||(v.phase==='lock'&&v.kind!=='prediction'))return false;
   const channel=safe(signal.source.platform==='youtube'?signal.source.channelName:signal.source.channelId??signal.source.channelName,128);if(!channel)return false;
   const id=safe(v.id,128),key=JSON.stringify([signal.source.platform,channel,v.kind,v.kind==='goal'?id:'']),old=entries.get(key),terminal=JSON.stringify([key,id]);
   if(old&&time<old.time)return false;
   const resumed=v.kind==='charity'&&v.phase==='begin'&&retired.has(terminal)&&time>retired.get(terminal)!;
   if(resumed){retired.delete(terminal);if(old?.value.id===id&&old.value.phase==='end')remove(key,false);}
   if((!resumed&&retired.has(terminal))||(old&&time<old.time)||(old?.value.id===id&&((!resumed&&old.value.phase==='end')||(old.value.phase==='lock'&&v.phase!=='end'&&v.phase!=='lock')||(time===old.time&&JSON.stringify(v)===JSON.stringify(old.value)))))return false;
   const now=Date.now();
   // A prediction lock is not completion; retain it until resolution.
   // Poll/goal updates can still arrive after an expected deadline.
   const deadline=v.phase==='end'?now+5000:v.kind==='goal'||v.kind==='charity'||(v.kind==='prediction'&&v.phase==='lock')?Infinity:count(v.expiresAtMs)?Math.max(now+30000,v.expiresAtMs+30000):now+300000;
   const phaseChanged=!old||old.value.id!==id||old.value.phase!==v.phase;
   if(old&&old.value.id!==id)remove(key);
   if(!entries.has(key)&&entries.size>=12)remove(entries.keys().next().value!);
   const e=entries.get(key)??{value:v,time,start:time,deadline,channel:'',platform:signal.source.platform};
   e.value={...v,id};e.time=time;e.deadline=deadline;e.channel=safe(signal.source.channelName,48)||channel;
   entries.set(key,e);if(v.phase==='end')remember(terminal,time);render(e);schedule();
   if(settings.onAnnouncement&&e.card&&phaseChanged&&v.phase!=='progress'&&signal.source.origin!=='replay'){
     const heading=e.card.querySelector('.engagement-heading')?.textContent??'';
     const title=e.card.querySelector('.engagement-title')?.textContent??'';
     const winner=e.card.querySelector('[data-winner=true] .engagement-choice-label')?.textContent;
     settings.onAnnouncement(heading+': '+title+(winner?' · '+winner:''));
   }
   return true;
  },
  configure(patch:Settings){if(disposed)return;settings={...settings,...patch};if(patch.position)surface.dataset.position=patch.position;for(const e of entries.values())render(e);schedule();},
  removeChannel(channel:string,channelId?:string,platform?:string){for(const [key,e] of entries)if((!platform||e.platform===platform)&&(liveSourceKey(e.platform,e.channel)===liveSourceKey(e.platform,channel)||(e.platform!=='youtube'&&JSON.parse(key)[1]===channelId)))remove(key,false);for(const key of retired.keys()){const [p,id]=JSON.parse(JSON.parse(key)[0]);if((!platform||p===platform)&&(p==='youtube'?id===channel:[channel,channelId].includes(id)))retired.delete(key);}schedule();},
  retainSources(sources:ReadonlySet<string>){for(const [key,e] of entries)if(!sources.has(liveSourceKey(e.platform,e.channel)))remove(key,false);schedule();},
  retainChannels(channels:ReadonlySet<string>){for(const [key,e] of entries)if(!channels.has(e.channel.toLowerCase()))remove(key,false);schedule();},
  clear(){if(timer!==undefined)clearTimeout(timer);timer=undefined;for(const key of entries.keys())remove(key,false);retired.clear();},
  dispose(){if(disposed)return;disposed=true;this.clear();surface.remove();},
 };
}
