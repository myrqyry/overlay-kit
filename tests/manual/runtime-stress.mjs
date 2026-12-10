// Synthetic, offline renderer benchmark. Run from repo root; no provider traffic.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {cpus,platform,release,loadavg} from 'node:os';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const seconds=Number(process.env.STRESS_SECONDS??12);
const rates=(process.env.STRESS_RATES??'5,25,80').split(',').map(Number);
assert.ok(Number.isFinite(seconds)&&seconds>=3&&seconds<=120);
assert.ok(rates.length&&rates.every(r=>Number.isFinite(r)&&r>0&&r<=300));
const includeEvents=process.env.STRESS_EVENTS!=='0';
const batching=process.env.STRESS_BATCHING!=='0';
const server=await createServer({root,cacheDir:'node_modules/.vite-stress',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
const report={commit:execFileSync('git',['rev-parse','--short','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
 dirty:!!execFileSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8'}).trim(),
 cpu:cpus()[0]?.model,logicalCpus:cpus().length,batching,os:platform()+' '+release(),seconds,viewport:'1280x720 DPR1; '+(includeEvents?'four':'three')+' 640x360 panels',runs:[]};
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 report.browser=browser.version();
 console.log(JSON.stringify({...report,runs:undefined}));
 for(const rate of rates){
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>new URL(route.request().url()).origin===new URL(server.resolvedUrls.local[0]).origin?route.continue():route.abort());
  await page.route('**/__runtime_stress__',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><head></head><body style="margin:0;background:transparent"></body></html>'}));
  await page.goto(server.resolvedUrls.local[0]+'__runtime_stress__');
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await page.evaluate(async ({includeEvents,batching})=>{
   await import('/demo/styles.css');
   const {createChatFeed,createEmoteWall}=await import('/src/views.ts');
   const {createAvatarScene}=await import('/src/avatar-scene.ts');
   const {sampleMessage}=await import('/demo/sample.ts');
   const {createEventOverlay}=await import('/src/events.ts');
   const {createEngagementWidget}=await import('/src/engagement-widget.ts');
   // Keep the renderers visible and use real bundled art, paints and CSS.
   const panel=(x,y)=>{const node=document.createElement('div');node.style.cssText='position:absolute;overflow:hidden;width:640px;height:360px;left:'+x+'px;top:'+y+'px';document.body.append(node);return node;};
   const roots=[panel(0,0),panel(640,0),panel(0,360)];
   if(includeEvents)roots.push(panel(640,360));
   const native={raf:window.requestAnimationFrame.bind(window),cancel:window.cancelAnimationFrame.bind(window),
    timeout:window.setTimeout.bind(window),clear:window.clearTimeout.bind(window),Resize:window.ResizeObserver};
   const rafs=new Set(),timers=new Set(),observed=new Map();
   window.requestAnimationFrame=callback=>{const id=native.raf(t=>{rafs.delete(id);callback(t);});rafs.add(id);return id;};
   window.cancelAnimationFrame=id=>{rafs.delete(id);native.cancel(id);};
   window.setTimeout=(callback,delay,...args)=>{const id=native.timeout(()=>{timers.delete(id);callback(...args);},delay);timers.add(id);return id;};
   window.clearTimeout=id=>{timers.delete(id);native.clear(id);};
   window.ResizeObserver=class extends native.Resize{
    constructor(callback){super(callback);observed.set(this,new Set());}
    observe(target,options){observed.get(this).add(target);super.observe(target,options);}
    unobserve(target){observed.get(this).delete(target);super.unobserve(target);}
    disconnect(){observed.get(this).clear();super.disconnect();}
   };
   const chat=createChatFeed(roots[0],{batching,maxActive:50,ttlMs:6000,fontSize:18,emoteSize:28,nameplateStyle:'floating',messageBackground:'name-paint',messageOutline:2,letterEnter:'typewriter',letterEnterMs:320,enter:'rise',exit:'fade'});
   const wall=createEmoteWall(roots[1],{batching,maxActive:100,ttlMs:6000,size:32,motion:'collide',wallExit:'shrink',wallExitMs:180});
   const avatars=createAvatarScene(roots[2],{maxActive:60,size:38,showNames:true});
   const events=includeEvents?createEventOverlay(roots[3],{audioEnabled:false,durationMs:1000,maxQueued:8,priority:true,motion:'fade',exit:'fade'}):null;
   const widgets=includeEvents?createEngagementWidget(roots[3],{poll:true,goal:true}):null;
   const counts=()=>({chat:chat.snapshot().length,wall:wall.snapshot().length,avatars:avatars.snapshot().length,
    eventActive:Number(events?.state().active??false),eventPending:events?.state().pending??0,widgets:roots[3]?.querySelectorAll('.overlay-engagement-card').length??0,
    dom:roots.reduce((sum,node)=>sum+node.querySelectorAll('*').length,0),wallDom:roots[1].querySelectorAll('[data-wall-item]').length,
    raf:rafs.size,timers:timers.size,observerTargets:[...observed.values()].reduce((sum,set)=>sum+set.size,0)});
   window.stress={roots,native,chat,wall,avatars,events,widgets,counts,sampleMessage};
  },{includeEvents,batching});
  await cdp.send('HeapProfiler.collectGarbage');
  const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
  const baseline=await metrics();
  const loadBefore=loadavg();
  const run=await page.evaluate(async({rate,seconds})=>{
   const {chat,wall,avatars,events,widgets,counts,native,sampleMessage,roots}=window.stress;
   const frames=[],receive=[],longTasks=[];
   const longSupported=PerformanceObserver.supportedEntryTypes.includes('longtask');
   const observer=longSupported?new PerformanceObserver(list=>longTasks.push(...list.getEntries().map(e=>e.duration))):null;
   observer?.observe({type:'longtask'});
   const peak=counts();let sent=0,lastFrame,frameId,alerts=0,widgetUpdates=0;
   const start=performance.now(),end=start+seconds*1000,total=Math.floor(rate*seconds);
   const sample=()=>{const current=counts();for(const key of Object.keys(peak))peak[key]=Math.max(peak[key],current[key]);};
   let lastSample=start;
   const onFrame=t=>{
    if(lastFrame!==undefined)frames.push(t-lastFrame);
    lastFrame=t;
    if(t-lastSample>=250){sample();lastSample=t;}
    frameId=native.raf(onFrame);
   };
   frameId=native.raf(onFrame);
   // Paced arrivals, bounded catch-up; report actual delivery instead of
   // pretending a stalled renderer met the requested throughput.
   await new Promise(done=>{
    const tick=()=>{
     const now=performance.now();
     const due=Math.min(total,Math.floor((now-start)*rate/1000)+1);
     const limit=Math.min(due,sent+8);
     while(sent<limit){
      const packet=sampleMessage(sent);
      packet.user={...packet.user,id:'viewer-'+sent%120,name:'Viewer '+sent%120,username:'viewer'+sent%120};
      const before=performance.now();
      chat.receive(packet);wall.receive(packet);avatars.receive(packet);
      // Exercise a separate bounded alert stream (2/s) and widget progress
      // (1/s); these are not synthetic alerts for every chat message.
      const eventDue=Math.floor((now-start)/500)+1;
      if(events&&alerts<eventDue){
       const time=Date.now(),type=alerts%3===0?'raid':'follow';
       events.receive({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'live'},event:{type,id:'alert'+alerts,occurredAtMs:time,receivedAtMs:time},actor:{platform:'twitch',username:'viewer'+alerts},measurements:{count:42}});
       alerts++;
      }
      const widgetDue=Math.floor((now-start)/1000)+1;
      if(widgets&&widgetUpdates<widgetDue){
       const time=Date.now();
       widgets.receive({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'live'},event:{type:'poll',occurredAtMs:time,receivedAtMs:time},engagement:{kind:'poll',id:'stress-poll',phase:widgetUpdates?'progress':'begin',title:'Next game?',choices:[{id:'a',title:'EarthBound',votes:widgetUpdates+1},{id:'b',title:'Other',votes:2}]}});
       widgetUpdates++;
      }
      receive.push(performance.now()-before);sent++;
     }
     if(now>=end){done();return;}
     native.timeout(tick,Math.max(0,Math.min(20,start+sent*1000/rate-performance.now())));
    };
    tick();
   });
   const elapsed=performance.now()-start;
   native.cancel(frameId);
   await new Promise(resolve=>native.timeout(resolve,0));
   observer?.disconnect();sample();
   const active=counts();
   const summary=values=>{
    const sorted=[...values].sort((a,b)=>a-b);
    const q=p=>sorted.length?Math.round(sorted[Math.max(0,Math.ceil(sorted.length*p)-1)]*100)/100:null;
    return {samples:sorted.length,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1)};
   };
   const result={rate,sent,alerts,widgetUpdates,expected:total,elapsedMs:Math.round(elapsed),actualRate:Math.round(sent/elapsed*100000)/100,
    frameMs:summary(frames),framesOver33:frames.filter(t=>t>33.4).length,receiveMs:summary(receive),
    longTasks:longSupported?{count:longTasks.length,totalMs:Math.round(longTasks.reduce((a,b)=>a+b,0)),maxMs:Math.round(Math.max(0,...longTasks))}:null,
    peak,active};
   chat.clear();wall.clear();avatars.clear();events?.clear();widgets?.clear();
   await new Promise(resolve=>native.raf(()=>native.raf(resolve)));
   result.afterClear=counts();
   chat.dispose();wall.dispose();avatars.dispose();events?.dispose();widgets?.dispose();
   await new Promise(resolve=>native.raf(()=>native.raf(resolve)));
   result.afterDispose=counts();
   for(const node of roots)node.remove();
   delete window.stress;
   return result;
  },{rate,seconds});
  await cdp.send('HeapProfiler.collectGarbage');
  const final=await metrics();
  run.heapAfterGcMiB={before:Math.round(baseline.JSHeapUsedSize/1048576*100)/100,afterDispose:Math.round(final.JSHeapUsedSize/1048576*100)/100};
  run.rendererTaskMs=Math.round((final.TaskDuration-baseline.TaskDuration)*1000);
  run.layoutCount=final.LayoutCount-baseline.LayoutCount;
  run.hostLoadAverage={before:loadBefore,after:loadavg()};
  run.errors=errors;
  report.runs.push(run);console.log(JSON.stringify(run));
  assert.equal(run.afterDispose.dom,0);assert.equal(run.afterDispose.observerTargets,0);
  assert.equal(run.afterDispose.raf,0);assert.equal(run.afterDispose.timers,0);
  assert.ok(run.peak.chat<=50&&run.peak.wall<=100&&run.peak.avatars<=60);
  assert.deepEqual(errors,[]);
  if(includeEvents){assert.ok(run.peak.eventActive===1&&run.peak.eventPending<=8&&run.peak.widgets===1);assert.equal(run.afterDispose.eventPending,0);assert.equal(run.afterDispose.widgets,0);}
  await page.close();
 }
 if(process.env.STRESS_OUTPUT)writeFileSync(process.env.STRESS_OUTPUT,JSON.stringify(report,null,2)+'\n');
}finally{await browser?.close();await server.close();}
