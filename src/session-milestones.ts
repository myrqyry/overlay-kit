import type {SocialSignalV1} from '@myrqyry/chatbus';
import {createEventBacking,widgetArrival,type WidgetMotion} from './event-appearance';
import {eventInteger,type OverlayLocale} from './overlay-locale';

const metrics=['subscriptions','gifts','bits','raids','raidViewers'] as const;
type Metric=typeof metrics[number];
export type SessionMilestones=Record<Metric,number>&{limited:boolean};
const empty=():SessionMilestones=>({subscriptions:0,gifts:0,bits:0,raids:0,raidViewers:0,limited:false});
const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
const identity=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length>0&&v.length<=max&&v===v.trim();
const platforms=new Set(['twitch','kick','youtube','tiktok']);
/** Counts observed notifications, not inferred purchases or historical provider totals.
 * Never evict a deduplication key during the session: freeze rather than recount. */
export function createSessionMilestones({capacity=8192,preview=false}:{capacity?:number;preview?:boolean}={}){
 const cap=Number.isFinite(capacity)?Math.max(1,Math.min(8192,Math.floor(capacity))):8192;
 let totals=empty();const seen=new Set<string>();
 return {
  receive(s:SocialSignalV1):boolean{
   if(totals.limited||s?.schemaVersion!==1||s.producer!=='chatbus'||!s.source||!s.event||s.source.origin!==(preview?'test':'live')||
      !platforms.has(s.source.platform)||!identity(s.source.channelName,128)||!identity(s.event.id,128)||
      !Number.isSafeInteger(s.event.occurredAtMs)||s.event.occurredAtMs<0||
      s.upstreamBatchId!==undefined||s.source.upstream==='streamlabs')return false;
   const key=JSON.stringify([s.source.platform,s.source.platform==='youtube'?s.source.channelName:s.source.channelName.toLowerCase(),s.event.id]);
   if(seen.has(key))return false;
   let metric:Metric,amount=1,viewers=0;
   switch(s.event.type){
    case 'subscription':
     if(s.subscription?.gift===true||s.subscription?.phase==='gift'||s.subscription?.phase==='end')return false;
     metric='subscriptions';break;
    case 'gift-subscription':
     if(!positive(s.measurements?.count))return false;
     metric='gifts';amount=s.measurements.count;break;
    case 'cheer':
     if(s.source.platform!=='twitch'||!positive(s.measurements?.bits))return false;
     metric='bits';amount=s.measurements.bits;break;
    case 'raid':
     metric='raids';if(positive(s.measurements?.count))viewers=s.measurements.count;break;
    default:return false;
   }
   if(seen.size>=cap||!Number.isSafeInteger(totals[metric]+amount)||!Number.isSafeInteger(totals.raidViewers+viewers)){
    totals.limited=true;return true;
   }
   seen.add(key);totals[metric]+=amount;totals.raidViewers+=viewers;return true;
  },
  snapshot:():SessionMilestones=>({...totals}),
  clear(){seen.clear();totals=empty();},
 };
}
type Settings={enabled?:boolean;preview?:boolean;position?:'top'|'bottom';locale?:OverlayLocale}&WidgetMotion;
const labels:Record<Metric,string>={subscriptions:'Sub notices',gifts:'Reported gifts',bits:'Bits',raids:'Raids',raidViewers:'Reported raid viewers'};
export function createSessionMilestoneWidget(root:HTMLElement,initial:Settings={}){
 let settings={...initial},disposed=false,live=false;
 const observed=createSessionMilestones(),sample=createSessionMilestones({preview:true});
 const doc=root.ownerDocument,surface=doc.createElement('aside');
 surface.className='overlay-engagement overlay-session-milestones';root.append(surface);
 let card:HTMLElement|undefined,heading:HTMLElement|undefined,note:HTMLElement|undefined;
 const values=new Map<Metric,HTMLElement>();
 const snapshot=()=>live||!settings.preview?observed.snapshot():sample.snapshot();
 function refresh(){
  surface.dataset.position=settings.position??'bottom';
  if(disposed||!settings.enabled){card?.remove();card=undefined;heading=undefined;note=undefined;values.clear();return;}
  if(!card){
   card=doc.createElement('section');card.className='overlay-engagement-card overlay-event-material overlay-session-milestones-card';
   createEventBacking(card);widgetArrival(card,settings);
   heading=doc.createElement('div');heading.className='engagement-heading';card.append(heading);
   const grid=doc.createElement('div');grid.className='session-milestone-grid';
   for(const metric of metrics){
    const cell=doc.createElement('div');cell.dataset.metric=metric;
    const value=doc.createElement('strong'),label=doc.createElement('span');label.textContent=labels[metric];cell.append(value,label);grid.append(cell);values.set(metric,value);
   }
   note=doc.createElement('div');note.className='session-milestone-note';card.append(grid,note);surface.append(card);
  }
  const counts=snapshot();
  heading!.textContent=settings.preview&&!live?'Preview session milestones':'Observed session milestones';
  for(const metric of metrics)values.get(metric)!.textContent=eventInteger(counts[metric],settings.locale);
  note!.textContent=counts.limited?'Tracking limit reached · totals frozen':'Since enabled · observed sources only';
 }
 refresh();
 return {
  receive(s:SocialSignalV1,synthetic=false){
   if(disposed||!settings.enabled)return false;
   if(synthetic){if(!settings.preview||live)return false;if(!sample.receive(s))return false;}
   else{
    if(s?.source?.origin!=='live')return false;
    const changed=observed.receive(s);
    if(!changed)return false;
    live=true;
   }
   refresh();return true;
  },
  configure(patch:Settings){if(disposed)return;const enabled=settings.enabled;settings={...settings,...patch};if(enabled&&!settings.enabled){observed.clear();sample.clear();}refresh();},
  snapshot,
  beginLive(){if(!disposed&&!live){live=true;sample.clear();refresh();}},
  clear(){observed.clear();sample.clear();live=false;refresh();},
  dispose(){disposed=true;observed.clear();sample.clear();refresh();surface.remove();},
 };
}
