import {observeSurfaceVisibility} from './obs-visibility';
import {prefersReducedMotion,subscribeReducedMotion} from './reduced-motion';
import type {ResizePool} from './resize-pool';

export interface RecursiveTrailSettings {
  wallTrailHalfLife?:number;
  wallTrailTwist?:number;
  wallTrailZoom?:number;
  wallTrailOpacity?:number;
  wallTrailDensity?:number;
  wallTrailResolution?:number;
  wallTrailSpin?:number;
  wallSpeed?:number;
  wallDistance?:number;
}
const bounded=(value:number|undefined,min:number,max:number,fallback:number)=>
  typeof value==='number'&&Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;
const radians=Math.PI/180;
export function feedbackBufferSize(width:number,height:number,quality:number):[number,number]{
  const w=bounded(width,1,100000,1),h=bounded(height,1,100000,1);
  const scale=Math.min(bounded(quality,25,100,50)/100,1280/w,1280/h,Math.sqrt(921600/(w*h)));
  return [Math.max(1,Math.floor(w*scale)),Math.max(1,Math.floor(h*scale))];
}
interface Anchor {x:number;y:number;w:number;h:number;phase:number;side:number;}
export function recursivePose(a:Anchor,age:number,width:number,height:number,speed:number,distance:number,spin:number){
  const radiusX=Math.max(0,Math.min(distance,(width-a.w)/2));
  const radiusY=Math.max(0,Math.min(distance,(height-a.h)/2));
  const centerX=Math.max(a.w/2+radiusX,Math.min(width-a.w/2-radiusX,a.x));
  const centerY=Math.max(a.h/2+radiusY,Math.min(height-a.h/2-radiusY,a.y));
  const phase=a.phase+age*speed*Math.PI*2/3.8;
  const x=centerX+radiusX*Math.cos(phase)*( .76+.24*Math.sin(phase*2.1));
  const y=centerY+radiusY*Math.sin(phase*1.35);
  const flight=Math.min(1,Math.max(0,age*speed/.85));
  const blend=flight*flight*(3-2*flight);
  const entry=a.side<0?-a.w:width+a.w;
  return {x:entry+(x-entry)*blend,y,angle:a.phase+age*spin*Math.PI*2};
}
interface Head {element:HTMLElement;art:HTMLElement;anchor?:Anchor;age:number;images?:HTMLImageElement[];moving:boolean;}
const MAX_HEADS=64;
const FRAME_MS=1000/30;

/** One opt-in history pair per wall. The existing DOM remains authoritative.
 * drawImage may taint these canvases; neither is ever read or exported. */
export function createRecursiveField(root:HTMLElement,pool:ResizePool,initial:RecursiveTrailSettings={}){
  const heads=new Map<string,Head>();
  let options:RecursiveTrailSettings={...initial};
  let enabled=false,disposed=false,failed=false,lost=false;
  let canvas:HTMLCanvasElement|undefined,history:HTMLCanvasElement|undefined;
  let ctx:CanvasRenderingContext2D|null=null,back:CanvasRenderingContext2D|null=null;
  let stopResize:(()=>void)|undefined,events:AbortController|undefined;
  let width=0,height=0,readyCount=0,frame:number|undefined,last=0,lastStamp=0,tailUntil=0;
  const win=root.ownerDocument.defaultView;
  let stopPreference:(()=>void)|undefined;
  const halfLife=()=>bounded(options.wallTrailHalfLife,.2,3,1.2);
  const pause=()=>{if(frame!==undefined)cancelAnimationFrame(frame);frame=undefined;last=lastStamp=0;};
  const resetHead=(head:Head)=>{
    if(head.moving){head.element.style.translate='';head.element.style.rotate='';head.moving=false;}
    head.age=0;
  };
  const clear=()=>{
    tailUntil=0;
    if(ctx&&canvas){ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);}
    if(back&&history){back.setTransform(1,0,0,1,0,0);back.clearRect(0,0,history.width,history.height);}
  };
  const runnable=()=>enabled&&!disposed&&!lost&&!failed&&visibility.visible()&&!prefersReducedMotion(win)&&width>0&&height>0;
  const schedule=()=>{
    if(frame===undefined&&runnable()&&(readyCount>0||tailUntil>0))frame=requestAnimationFrame(tick);
  };
  const resize=()=>{
    if(!canvas||!history)return;
    const w=root.clientWidth,h=root.clientHeight;
    const [bw,bh]=feedbackBufferSize(w,h,bounded(options.wallTrailResolution,25,100,50));
    if(w!==width||h!==height||canvas.width!==bw||canvas.height!==bh){
      width=w;height=h;canvas.width=history.width=bw;canvas.height=history.height=bh;clear();
    }
    schedule();
  };
  function stamp(head:Head,p:ReturnType<typeof recursivePose>,sx:number,sy:number){
    if(!back||!head.anchor)return false;
    // Complex FFZ shader/filter/hidden modifiers remain DOM-only.
    if(Number(head.art.dataset.modifierFlags??0)!==0)return false;
    head.images??=(head.art instanceof HTMLImageElement?[head.art]:Array.from(head.art.querySelectorAll('img'))).slice(0,8);
    if(!head.images.length)return false;
    const base=head.images[0]!;
    if(!base.complete||!base.naturalWidth||!base.naturalHeight)return false;
    const {w,h}=head.anchor;
    const fit=Math.min(w/base.naturalWidth,h/base.naturalHeight);
    const dw=base.naturalWidth*fit,dh=base.naturalHeight*fit;
    back.save();
    try{
      back.setTransform(sx,0,0,sy,0,0);back.translate(p.x,p.y);back.rotate(p.angle);
      for(const img of head.images)if(img.complete&&img.naturalWidth&&img.naturalHeight){
        const scale=Math.min(dw/img.naturalWidth,dh/img.naturalHeight);
        const iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;
        back.drawImage(img,-iw/2,-ih/2,iw,ih);
      }
      return true;
    }catch{return false;}finally{back.restore();}
  }
  function tick(now:number){
    frame=undefined;
    if(!runnable()||!ctx||!canvas||!back||!history)return;
    if(!readyCount&&now>=tailUntil){clear();last=lastStamp=0;return;}
    if(last&&now-last<FRAME_MS-.5){schedule();return;}
    const realDt=last?(now-last)/1000:1/30;
    const dt=Math.min(.25,realDt);
    last=now;
    const stampNow=!lastStamp||now-lastStamp>=1000/bounded(options.wallTrailDensity,5,30,20)-2;
    if(stampNow)lastStamp=now;
    const bw=canvas.width,bh=canvas.height,sx=bw/width,sy=bh/height;
    const twist=bounded(options.wallTrailTwist,-40,40,8)*radians*dt;
    const zoom=Math.pow(1+bounded(options.wallTrailZoom,-30,30,-8)/100,dt);
    back.setTransform(1,0,0,1,0,0);back.globalAlpha=1;back.clearRect(0,0,bw,bh);
    back.translate(bw/2,bh/2);back.rotate(twist);back.scale(zoom,zoom);
    back.globalAlpha=Math.pow(.5,realDt/halfLife());
    back.drawImage(canvas,-bw/2,-bh/2);
    back.globalAlpha=bounded(options.wallTrailOpacity,0,100,70)/100;
    let count=0,stamped=false;
    for(const head of heads.values()){
      if(!head.anchor)continue;
      if(++count>MAX_HEADS){if(head.moving)resetHead(head);continue;}
      head.age+=dt;
      const p=recursivePose(head.anchor,head.age,width,height,bounded(options.wallSpeed,.25,4,1),bounded(options.wallDistance,0,160,24),bounded(options.wallTrailSpin,-2,2,.6));
      head.element.style.translate=(p.x-head.anchor.x)+'px '+(p.y-head.anchor.y)+'px';
      head.element.style.rotate=p.angle+'rad';head.moving=true;
      if(stampNow&&back.globalAlpha>0)stamped=stamp(head,p,sx,sy)||stamped;
    }
    if(stamped)tailUntil=now+halfLife()*8000;
    back.globalAlpha=1;back.setTransform(1,0,0,1,0,0);
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,bw,bh);ctx.drawImage(history,0,0);
    schedule();
  }
  const preference=()=>{
    if(!visibility.visible()||prefersReducedMotion(win)){pause();clear();for(const head of heads.values())resetHead(head);}
    else schedule();
  };
  const visibility=observeSurfaceVisibility(root.ownerDocument,()=>{if(enabled)preference();});
  const disable=()=>{
    enabled=false;pause();stopResize?.();stopResize=undefined;events?.abort();events=undefined;
    stopPreference?.();stopPreference=undefined;
    for(const head of heads.values())resetHead(head);
    canvas?.remove();if(canvas)canvas.width=canvas.height=1;if(history)history.width=history.height=1;
    canvas=history=undefined;ctx=back=null;tailUntil=0;width=height=0;lost=false;
  };
  return {
    get active(){return enabled&&!failed;},
    track(id:string,element:HTMLElement,art:HTMLElement){
      if(disposed)return;
      const old=heads.get(id);if(old){if(old.anchor)readyCount--;resetHead(old);}
      heads.set(id,{element,art,age:0,moving:false});
    },
    anchor(id:string,left:number,top:number,w:number,h:number,phase:number,side:number){
      const head=heads.get(id);if(!head)return;
      if(!head.anchor)readyCount++;
      head.anchor={x:left+w/2,y:top+h/2,w,h,phase,side};schedule();
    },
    untrack(id:string,preserveExit=false){
      const head=heads.get(id);if(!head)return;
      if(head.anchor)readyCount--;
      if(!preserveExit)resetHead(head);heads.delete(id);schedule();
    },
    configure(patch:RecursiveTrailSettings){
      const before=options.wallTrailResolution;
      for(const key of ['wallTrailHalfLife','wallTrailTwist','wallTrailZoom','wallTrailOpacity','wallTrailDensity','wallTrailResolution','wallTrailSpin','wallSpeed','wallDistance'] as const)if(patch[key]!==undefined)options[key]=patch[key];
      if(enabled&&before!==options.wallTrailResolution)resize();
    },
    setEnabled(value:boolean){
      if(disposed||value===enabled)return;
      if(!value){disable();return;}
      failed=false;
      canvas=document.createElement('canvas');history=document.createElement('canvas');
      try{ctx=canvas.getContext('2d');back=history.getContext('2d');}catch{ctx=back=null;}
      if(!ctx||!back){failed=true;disable();return;}
      enabled=true;canvas.className='overlay-wall-recursion';canvas.setAttribute('aria-hidden','true');root.prepend(canvas);
      events=new AbortController();const signal=events.signal;
      window.addEventListener('resize',resize,{signal});
      stopPreference=subscribeReducedMotion(win,preference);
      for(const surface of [canvas,history]){
        surface.addEventListener('contextlost',()=>{lost=true;pause();for(const head of heads.values())resetHead(head);},{signal});
        surface.addEventListener('contextrestored',()=>{lost=!!ctx?.isContextLost?.()||!!back?.isContextLost?.();if(!lost){clear();schedule();}},{signal});
      }
      stopResize=pool.subscribe([root],resize);resize();
    },
    clear,
    dispose(){if(disposed)return;disable();disposed=true;visibility.dispose();heads.clear();readyCount=0;},
  };
}
