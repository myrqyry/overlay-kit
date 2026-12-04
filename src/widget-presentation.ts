export type WidgetPresentation={compact?:boolean;dimAfterSeconds?:number};
type Entry={key:string;delay:number;since:number;deadline:number};
const clocks=new WeakMap<Document,ReturnType<typeof createPresentationClock>>();
/** One pending deadline scheduler per document, shared by persistent widgets.
 * No recurring animation or timer remains after the last card dims. */
function createPresentationClock(){
 const entries=new WeakMap<HTMLElement,Entry>(),pending=new Map<HTMLElement,number>();
 let timer:ReturnType<typeof setTimeout>|undefined,scheduled=Infinity;
 function schedule(){
  let next=Infinity;for(const deadline of pending.values())next=Math.min(next,deadline);
  if(next===scheduled)return;
  if(timer!==undefined)clearTimeout(timer);timer=undefined;scheduled=next;
  if(Number.isFinite(next))timer=setTimeout(()=>{
   timer=undefined;scheduled=Infinity;
   const now=performance.now();
   for(const [card,deadline] of pending)if(deadline<=now){card.dataset.widgetDimmed='true';pending.delete(card);}
   schedule();
  },Math.max(1,next-performance.now()));
 }
 return {
  update(card:HTMLElement,key:string,settings:WidgetPresentation,terminal=false){
   card.dataset.widgetCompact=String(settings.compact===true);
   const raw=settings.dimAfterSeconds;
   const delay=!terminal&&typeof raw==='number'&&Number.isFinite(raw)&&raw>0?Math.min(120,Math.max(5,raw))*1000:0;
   const now=performance.now(),old=entries.get(card);
   const since=old&&old.key===key&&old.delay>0&&delay>0?old.since:now;
   const deadline=since+delay;
   entries.set(card,{key,delay,since,deadline});
   card.dataset.widgetAutoDim=String(delay>0);
   card.dataset.widgetDimmed=String(delay>0&&now>=deadline);
   if(delay>0&&now<deadline)pending.set(card,deadline);else pending.delete(card);
   schedule();
  },
  remove(card:HTMLElement|undefined){
   if(!card)return;entries.delete(card);pending.delete(card);
   delete card.dataset.widgetCompact;delete card.dataset.widgetAutoDim;delete card.dataset.widgetDimmed;
   schedule();
  },
 };
}
export function widgetPresentation(doc:Document){
 let clock=clocks.get(doc);if(!clock){clock=createPresentationClock();clocks.set(doc,clock);}return clock;
}
