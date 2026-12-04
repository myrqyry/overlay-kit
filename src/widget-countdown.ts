/** Display clocks never own provider lifecycle or extend widget leases. */
type Tick=(now:number)=>boolean;
const clocks=new WeakMap<Document,ReturnType<typeof createClock>>();
function createClock(){
 const active=new Set<Tick>();
 let timer:ReturnType<typeof setTimeout>|undefined;
 function schedule(){
  if(timer!==undefined||!active.size)return;
  timer=setTimeout(()=>{
   timer=undefined;const now=Date.now();
   for(const tick of active)if(!tick(now))active.delete(tick);
   schedule();
  },1000);
 }
 return {
  add(tick:Tick){active.add(tick);schedule();},
  remove(tick:Tick){active.delete(tick);if(!active.size&&timer!==undefined){clearTimeout(timer);timer=undefined;}},
 };
}
function clockFor(doc:Document){
 let clock=clocks.get(doc);if(!clock){clock=createClock();clocks.set(doc,clock);}return clock;
}
const valid=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
function format(seconds:number){
 const minutes=Math.floor(seconds/60),rest=String(seconds%60).padStart(2,'0');
 return minutes+':'+rest;
}
type Spec={start:number;end:number;displayOnly?:boolean;identity?:string};
export function createWidgetCountdowns(doc:Document){
 const clock=clockFor(doc);
 const entries=new Map<HTMLElement,{row:HTMLElement;label:HTMLElement;fill:HTMLElement;spec:Spec;tick:Tick}>();
 function remove(card:HTMLElement|undefined){
  if(!card)return;
  const entry=entries.get(card);if(!entry)return;
  clock.remove(entry.tick);entry.row.remove();entries.delete(card);
 }
 return {
  update(card:HTMLElement,spec:Spec|undefined){
   if(!spec||!valid(spec.start)||!valid(spec.end)){remove(card);return;}
   let entry=entries.get(card);
   if(!entry){
    const row=doc.createElement('div');row.className='widget-countdown';
    const label=doc.createElement('div');label.className='widget-countdown-label';
    const track=doc.createElement('div');track.className='widget-countdown-track';track.setAttribute('aria-hidden','true');
    const fill=doc.createElement('div');fill.className='widget-countdown-fill';track.append(fill);row.append(label,track);
    const item={row,label,fill,spec,tick:(now:number)=>{
     const s=item.spec,remaining=Math.max(0,s.end-now);
     const labelText=remaining===0?'Deadline reached':(s.displayOnly?'Display time remaining':'Time remaining')+' · '+format(Math.ceil(remaining/1000));
     if(label.textContent!==labelText)label.textContent=labelText;
     const duration=s.end-s.start;
     track.hidden=duration<=0;
     const ratio=duration>0?Math.max(0,Math.min(1,remaining/duration)):0;
     const transform='scaleX('+Number(ratio.toFixed(6))+')';
     if(fill.style.transform!==transform)fill.style.transform=transform;
     return remaining>0;
    }};
    entries.set(card,item);entry=item;
   }
   // A repeat observation of an unchanged pin lease must not refill its bar.
   if(spec.displayOnly&&entry.spec.identity===spec.identity&&entry.spec.end===spec.end)spec={...spec,start:entry.spec.start};
   entry.spec=spec;
   entry.row.title=spec.displayOnly?'Remaining display lease, not a guaranteed provider unpin time':'Progress relative to the first observed event, not necessarily the provider start time';
   if(entry.row.parentNode!==card)card.append(entry.row);
   if(entry.tick(Date.now()))clock.add(entry.tick);else clock.remove(entry.tick);
  },
  remove,
  clear(){for(const card of entries.keys())remove(card);},
 };
}
