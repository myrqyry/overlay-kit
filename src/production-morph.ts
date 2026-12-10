// Per-Browser-Source OBS CustomEvent. Presentation only, no network or commands.
interface MorphFrame {
 version:1;session:string;progress:number;eased:number;state:1|2|3;duration:number;timestamp:number;opacity:number;
}
function parse(raw:unknown,now:number):MorphFrame|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const v=raw as Partial<MorphFrame>;
 if(v.version!==1||typeof v.session!=='string'||! /^[1-9][0-9]{0,19}$/.test(v.session)||
    typeof v.progress!=='number'||!Number.isFinite(v.progress)||v.progress<0||v.progress>1||
    typeof v.eased!=='number'||!Number.isFinite(v.eased)||v.eased<0||v.eased>1||
    (v.state!==1&&v.state!==2&&v.state!==3)||
    (v.state===2&&(v.progress!==1||v.eased!==1))||
    typeof v.duration!=='number'||!Number.isInteger(v.duration)||v.duration<250||v.duration>30000||
    typeof v.opacity!=='number'||!Number.isInteger(v.opacity)||v.opacity<0||v.opacity>100||
    typeof v.timestamp!=='number'||!Number.isSafeInteger(v.timestamp)||v.timestamp>now||now-v.timestamp>750)return null;
 return v as MorphFrame;
}
export function bindProductionMorph(root:HTMLElement,host:Window=window){
 let last:MorphFrame|null=null,initial=1,offset=0;
 const receive=(event:Event)=>{
  const now=Date.now(),next=parse((event as CustomEvent).detail,now);
  if(!next)return;
  if(last&&next.timestamp<last.timestamp)return;
  if(!last||next.session!==last.session){
   if(next.state!==1||next.eased>=1)return;
   const css=root.style.opacity||host.getComputedStyle(root).opacity;
   const actual=css===""?1:Number(css);
   initial=Number.isFinite(actual)?Math.min(1,Math.max(0,actual)):1;
   offset=next.eased;
  }else{
   if(last.state!==1||next.progress<last.progress||next.eased<last.eased||
      next.opacity!==last.opacity||next.duration!==last.duration||now-last.timestamp>750)return;
  }
  last=next;
  if(next.state===3)return; // hold the last applied presentation on abort
  const p=Math.max(0,Math.min(1,(next.eased-offset)/(1-offset)));
  root.style.opacity=String(initial+(next.opacity/100-initial)*p);
 };
 host.addEventListener('synapseProductionMorphV1',receive);
 return ()=>host.removeEventListener('synapseProductionMorphV1',receive);
}
