import {prefersReducedMotion,subscribeReducedMotion} from './reduced-motion';

interface Band {top:number;height:number}
export function findDanmakuLane(height:number,needed:number,gap:number,bands:readonly Band[],bottom=false):number|null{
  if(needed<=0||needed>height)return null;
  let top=0;
  const sorted=bands.map(b=>bottom?{top:height-b.top-b.height,height:b.height}:b).sort((a,b)=>a.top-b.top);
  for(const b of sorted){
    if(top+needed+gap<=b.top)break;
    top=Math.max(top,b.top+b.height+gap);
  }
  if(top+needed>height)return null;
  return bottom?height-top-needed:top;
}
interface Flight {id:string;row:HTMLElement;x:number;y:number;started:number|null}
interface Settings {enabled:boolean;speed:number;padding:number;gap:number;bottom:boolean}

/** One clock per chat root. Scene remains the owner of capacity, TTL,
 * moderation and DOM disposal. The individual translate property is reserved
 * for travel, independent from the existing paint/identity renderer. */
export function createChatDanmaku(root:HTMLElement,retire:(id:string)=>void){
  const win=root.ownerDocument.defaultView;
  const rows=new Map<HTMLElement,Flight>();
  let state:Settings={enabled:false,speed:1,padding:18,gap:8,bottom:true};
  let frame:number|null=null,last:number|null=null,stopPreference:(()=>void)|undefined;
  let reduced=false,disposed=false;
  const reset=(f:Flight)=>{
    f.started=null;f.row.dataset.danmakuState='waiting';
    f.row.style.removeProperty('--danmaku-x');f.row.style.removeProperty('--danmaku-y');
  };
  const restore=(f:Flight)=>{
    f.started=null;delete f.row.dataset.danmakuState;delete f.row.dataset.danmakuClipped;
    f.row.style.removeProperty('--danmaku-x');f.row.style.removeProperty('--danmaku-y');
  };
  const stop=()=>{
    if(frame!==null)win?.cancelAnimationFrame(frame);
    frame=null;last=null;
  };
  const schedule=()=>{
    if(!disposed&&state.enabled&&rows.size&&frame===null&&typeof win?.requestAnimationFrame==='function')
      frame=win.requestAnimationFrame(tick);
  };
  function tick(now:number){
    frame=null;
    if(disposed||!state.enabled)return;
    const dt=last===null?0:Math.max(0,(now-last)/1000);last=now;
    const width=root.clientWidth,height=root.clientHeight;
    const pad=Math.min(state.padding,Math.max(0,(Math.min(width,height)-1)/2));
    const available=height-2*pad;
    if(width<=0||available<=0){schedule();return;}
    const gap=state.gap;
    const velocity=Math.max(60,width/8)*state.speed;
    // Read layout before any position writes. offsetTop includes the floating
    // label's top margin; its overhang is reserved in the occupied band.
    const measured=[...rows.values()].filter(f=>f.row.parentElement===root).map(f=>({
      f,w:f.row.offsetWidth,h:f.row.offsetHeight+Math.max(0,f.row.offsetTop),clipped:f.row.scrollHeight>f.row.offsetHeight+2,
    }));
    const active:typeof measured=[];
    const done:Flight[]=[];
    const waiting:Flight[]=[];
    for(const m of measured){
      const {f,w,h}=m;
      if(f.started===null)continue;
      if(reduced){
        if(now-f.started>=8000/state.speed){done.push(f);continue;}
        f.x=Math.max(pad,width-pad-w);
      }else f.x-=velocity*dt;
      if(f.x+w<=0){done.push(f);continue;}
      const blockers=active.filter(a=>reduced||(a.f.x+a.w+gap>f.x&&f.x+w+gap>a.f.x))
        .map(a=>({top:a.f.y-pad,height:a.h}));
      if(f.y<pad||f.y+h>height-pad||blockers.some(b=>f.y-pad+h+gap>b.top&&b.top+b.height+gap>f.y-pad)){
        const y=findDanmakuLane(available,h,gap,blockers,state.bottom);
        if(y===null){f.started=null;waiting.push(f);continue;}
        f.y=y+pad;
      }
      active.push(m);
    }
    const finished=new Set(done);
    for(const m of measured){
      const {f,w,h}=m;
      if(f.started!==null||finished.has(f)||w<=0||h<=0)continue;
      const blockers=active.filter(a=>reduced||a.f.x+a.w+gap>width)
        .map(a=>({top:a.f.y-pad,height:a.h}));
      const y=findDanmakuLane(available,h,gap,blockers,state.bottom);
      if(y===null)continue;
      f.x=reduced?Math.max(pad,width-pad-w):width;f.y=y+pad;f.started=now;active.push(m);
    }
    for(const f of waiting)if(f.started===null)reset(f);
    for(const {f,clipped} of active){
      f.row.toggleAttribute('data-danmaku-clipped',clipped);
      f.row.dataset.danmakuState='flying';
      f.row.style.setProperty('--danmaku-x',f.x+'px');
      f.row.style.setProperty('--danmaku-y',f.y+'px');
    }
    for(const f of done)retire(f.id);
    if(!rows.size)last=null;
    schedule();
  }
  return {
    add(id:string,row:HTMLElement){
      const f:Flight={id,row,x:0,y:0,started:null};rows.set(row,f);
      if(state.enabled){reset(f);schedule();}
      return ()=>{rows.delete(row);restore(f);if(!rows.size)stop();};
    },
    configure(next:Settings){
      if(disposed)return;
      const changed=next.enabled!==state.enabled;
      state=next;
      if(!state.enabled){
        if(changed){stop();stopPreference?.();stopPreference=undefined;for(const f of rows.values())restore(f);}
        return;
      }
      if(changed){
        reduced=prefersReducedMotion(win);
        stopPreference=subscribeReducedMotion(win,()=>{
          const value=prefersReducedMotion(win);if(value===reduced)return;
          reduced=value;last=null;for(const f of rows.values())reset(f);schedule();
        });
        for(const f of rows.values())reset(f);
      }
      schedule();
    },
    dispose(){disposed=true;stop();stopPreference?.();for(const f of rows.values())restore(f);rows.clear();},
  };
}
