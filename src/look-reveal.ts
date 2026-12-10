export interface LookReveal {mode:'soft'|'stagger';duration:number}
export function normalizeLookReveal(raw:unknown):LookReveal|null{
 if(!raw||typeof raw!=='object')return null;
 const v=raw as Partial<LookReveal>;
 return (v.mode==='soft'||v.mode==='stagger')&&typeof v.duration==='number'&&Number.isInteger(v.duration)&&v.duration>=200&&v.duration<=1200?{mode:v.mode,duration:v.duration}:null;
}
export function lookRevealTiming(spec:LookReveal,index:number):KeyframeAnimationOptions{
 const stagger=spec.mode==='stagger';
 return {duration:stagger?spec.duration*.7:spec.duration,delay:stagger?spec.duration*.1*Math.max(0,Math.min(3,index)):0,easing:'cubic-bezier(.2,.7,.2,1)',fill:'backwards'};
}
export function createLookReveal(root:HTMLElement,reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches){
 let animation:Animation|undefined;
 function cancel(){animation?.cancel();animation=undefined;}
 return {cancel,play(raw:unknown,index:number,crisp:boolean){
  cancel();
  const spec=normalizeLookReveal(raw);
  if(!spec||crisp||reduced()||typeof root.animate!=='function')return;
  const next=root.animate([{opacity:.45},{opacity:1}],lookRevealTiming(spec,index));
  animation=next;void next.finished.then(()=>{if(animation===next)animation=undefined;},()=>{if(animation===next)animation=undefined;});
 }};
}
