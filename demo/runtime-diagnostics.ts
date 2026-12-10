import {observeSurfaceVisibility} from '../src/obs-visibility';
// Independent, opt-in browser diagnostics. No transport, telemetry, or renderer ownership.
const SAMPLE_CAP=250;
const REPORT_MS=1000;
export function diagnosticsRequested(search:string):boolean{
 const value=new URLSearchParams(search).get('debug');
 return value==='1'||value==='true';
}
export function summarizeFrameGaps(gaps:readonly number[]){
 const valid=gaps.filter(n=>Number.isFinite(n)&&n>0).sort((a,b)=>a-b);
 if(!valid.length)return null;
 const q=(p:number)=>valid[Math.max(0,Math.ceil(p*valid.length)-1)]!;
 const p50=q(.5);
 return {p50,p95:q(.95),p99:q(.99),worst:valid[valid.length-1]!,slow:valid.filter(n=>n>p50*1.5).length};
}
type FrameSummary=NonNullable<ReturnType<typeof summarizeFrameGaps>>;
type DiagnosticSnapshot=FrameSummary&{
 fps:number;samples:number;active:number;longTasks:number|null;longTaskMs:number|null;heapMiB:number|null;
};
/** Report browser RAF intervals, not OBS compositor or GPU timing.
 * The only per-frame work is a bounded ring write and timestamp bookkeeping. */
export function createRuntimeDiagnostics(host:HTMLElement,view:string,activeCount:()=>number){
 const doc=host.ownerDocument,win=doc.defaultView!;
 const panel=doc.createElement('pre');
 panel.className='overlay-runtime-diagnostics';
 panel.setAttribute('aria-label','Browser runtime diagnostics');
 host.append(panel);
 const samples=new Float64Array(SAMPLE_CAP);
 let cursor=0,length=0,frames=0,started:number|undefined,previous:number|undefined;
 let request:number|undefined,observer:PerformanceObserver|undefined;
 let longTasks=0,longTaskMs=0,disposed=false;
 let state:DiagnosticSnapshot|null=null;
 const waiting=()=>{panel.textContent='DEBUG · '+view.toUpperCase()+'\nCollecting browser frame timing…';};
 const reset=()=>{cursor=length=frames=longTasks=longTaskMs=0;started=previous=undefined;state=null;};
 const consume=(entries:PerformanceEntry[])=>{
  for(const entry of entries){if(Number.isFinite(entry.duration)&&entry.duration>=0){longTasks++;longTaskMs+=entry.duration;}}
 };
 function stop(){
  if(request!==undefined)win.cancelAnimationFrame(request);
  request=undefined;observer?.disconnect();observer=undefined;reset();
 }
 function start(){
  if(disposed||!surfaceVisibility.visible()||request!==undefined)return;
  reset();waiting();
  if(typeof PerformanceObserver!=='undefined'&&PerformanceObserver.supportedEntryTypes?.includes('longtask')){
   try{observer=new PerformanceObserver(list=>consume(list.getEntries()));observer.observe({entryTypes:['longtask']});}
   catch{observer?.disconnect();observer=undefined;}
  }
  request=win.requestAnimationFrame(tick);
 }
 function tick(now:number){
  request=undefined;
  if(disposed||!surfaceVisibility.visible())return;
  started??=now;
  if(previous!==undefined&&now>previous){
   samples[cursor]=now-previous;cursor=(cursor+1)%SAMPLE_CAP;length=Math.min(length+1,SAMPLE_CAP);frames++;
  }
  previous=now;
  const elapsed=now-started;
  if(elapsed>=REPORT_MS){
   const summary=summarizeFrameGaps(Array.from(samples.subarray(0,length)));
   if(summary){
    if(observer)consume(observer.takeRecords());
    const bytes=(win.performance as Performance&{memory?:{usedJSHeapSize?:number}}).memory?.usedJSHeapSize;
    state={...summary,fps:frames*1000/elapsed,samples:length,active:activeCount(),
      longTasks:observer?longTasks:null,longTaskMs:observer?longTaskMs:null,
      heapMiB:typeof bytes==='number'&&Number.isFinite(bytes)?bytes/1048576:null};
    const s=state;
    panel.textContent=[
     'DEBUG · '+view.toUpperCase()+' · browser RAF',
     s.fps.toFixed(1)+' callbacks/s · '+s.active+' active',
     'p50 '+s.p50.toFixed(1)+' · p95 '+s.p95.toFixed(1)+' · p99 '+s.p99.toFixed(1)+' ms',
     'Worst '+s.worst.toFixed(1)+' ms · slow gaps '+s.slow+'/'+s.samples,
     'Long tasks '+(s.longTasks===null?'n/a':s.longTasks+' ('+s.longTaskMs!.toFixed(0)+' ms)'),
     'JS heap '+(s.heapMiB===null?'n/a':s.heapMiB.toFixed(1)+' MiB'),
    ].join('\n');
   }
   cursor=length=frames=longTasks=longTaskMs=0;started=now;
  }
  request=win.requestAnimationFrame(tick);
 }
 const visibility=()=>{if(!surfaceVisibility.visible()){stop();panel.textContent='DEBUG · paused (hidden)';}else start();};
 const surfaceVisibility=observeSurfaceVisibility(doc,visibility);
 waiting();start();
 return {snapshot:()=>state,dispose(){if(disposed)return;disposed=true;stop();surfaceVisibility.dispose();panel.remove();}};
}
