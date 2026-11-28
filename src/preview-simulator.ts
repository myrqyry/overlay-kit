/** One paced, cancellable synthetic stream. Never catches up with an unbounded burst. */
export function createPreviewSimulator(emit:()=>void,changed:(running:boolean,sent:number,total:number)=>void){
  let timer:ReturnType<typeof setTimeout>|undefined;
  let active=false,sent=0,total=0,start=0;
  const stop=()=>{
    if(timer!==undefined)clearTimeout(timer);
    timer=undefined;active=false;changed(false,sent,total);
  };
  return {
    running:()=>active,
    stop,
    start(rate:number,seconds:number){
      stop();
      if(!Number.isFinite(rate)||!Number.isFinite(seconds)||rate<=0||seconds<=0)return;
      rate=Math.min(80,Math.max(1,rate));seconds=Math.min(60,Math.max(1,seconds));
      total=Math.floor(rate*seconds);sent=0;active=true;start=performance.now();
      changed(true,sent,total);
      const tick=()=>{
        timer=undefined;if(!active)return;
        const elapsed=performance.now()-start;
        const due=Math.min(total,Math.floor((elapsed+.1)*rate/1000));
        const limit=Math.min(due,sent+8);
        while(sent<limit&&active){emit();sent++;}
        if(!active)return;
        if(sent>=total||elapsed>=seconds*1000){stop();return;}
        changed(true,sent,total);
        timer=setTimeout(tick,Math.max(1,start+(sent+1)*1000/rate-performance.now()));
      };
      timer=setTimeout(tick,1000/rate);
    },
  };
}
