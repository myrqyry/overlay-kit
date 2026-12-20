import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-spiral-path',server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try{
 await server.listen();const base=server.resolvedUrls.local[0];
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage();
 await page.route('**/spiral-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body><main id="overlay-root"></main></body></html>'}));
 await page.goto(base+'spiral-fixture');
 await page.evaluate(async()=>{
  const {createTriggerPresentation}=await import('/src/trigger-presentation.ts');
  const p=createTriggerPresentation(document.querySelector('#overlay-root'));
  p.show({effect:'spiral',label:'Spiral',key:'!spiral',durationMs:6000});
 });
 await page.waitForFunction(()=>document.querySelectorAll('.overlay-spectacle-path[data-artwork=ready]').length===36);
 const inspect=async(t)=>page.locator('.overlay-spectacle-path').evaluateAll((es,t)=>es.map(e=>{
  const a=e.getAnimations()[0],timing=a.effect.getTiming();a.pause();a.currentTime=Number(timing.delay)+Number(timing.duration)*t;
  const r=e.getBoundingClientRect(),x=r.x+r.width/2-innerWidth/2,y=r.y+r.height/2-innerHeight/2;
  const m=new DOMMatrix(getComputedStyle(e).transform);
  return {x,y,r:Math.hypot(x,y)/Math.min(innerWidth,innerHeight),scale:Math.hypot(m.a,m.b),delay:Number(timing.delay),duration:Number(timing.duration)};
 }),t);
 const series=[];
 for(const viewport of [{width:720,height:720},{width:1280,height:720},{width:450,height:800}]){
  await page.setViewportSize(viewport);
  let last=await inspect(0),maxDip=0;
  const turns=last.map(()=>0),initial=last.map(p=>p.r);
  assert.ok(last.every(p=>Math.hypot(p.x-last[0].x,p.y-last[0].y)<1),'all sprites enter the same spiral track');
  assert.ok(last.every((p,i)=>i===0||p.delay>last[i-1].delay),'ordered emission, not a synchronized expanding ring');
  assert.ok(last.at(-1).delay>=last[0].duration*.9,'train spans almost the entire three-turn track');
  const startScale=last[0].scale;
  for(let i=1;i<=64;i++){
   const next=await inspect(i/64);
   assert.ok(next.every(p=>Math.hypot(p.x-next[0].x,p.y-next[0].y)<1),'every emote follows the same path');
   assert.ok(next.every(p=>Math.abs(p.scale-startScale)<.002),'emote size remains constant');
   maxDip=Math.max(maxDip,...next.map((p,j)=>last[j].r-p.r));
   next.forEach((p,j)=>{const q=last[j];turns[j]+=Math.atan2(q.x*p.y-q.y*p.x,q.x*p.x+q.y*p.y)/(2*Math.PI);});last=next;
  }
  // Inspect all sprites at one shared elapsed cue time, not independently.
  const train=await page.locator('.overlay-spectacle-path').evaluateAll(es=>es.map(e=>{
   const a=e.getAnimations()[0];a.pause();a.currentTime=2700;
   const r=e.getBoundingClientRect(),x=r.x+r.width/2-innerWidth/2,y=r.y+r.height/2-innerHeight/2;
   return {r:Math.hypot(x,y)/Math.min(innerWidth,innerHeight),opacity:Number(getComputedStyle(e).opacity)};
  }));
  const visible=train.filter(p=>p.opacity>.1);
  assert.ok(visible.length>=28,'most of the emotes form a visible spiral simultaneously');
  assert.ok(Math.max(...visible.map(p=>p.r))-Math.min(...visible.map(p=>p.r))>.30,'visible train spans inner and outer coils at the same time');
  assert.ok(visible.every((p,i)=>i===0||p.r<visible[i-1].r),'ordered outward train');
  series.push({viewport,maxDip,last,turns,initial});
  console.log(viewport,'largest reverse radial step:',maxDip.toFixed(4),'turns:',Math.min(...turns).toFixed(3),Math.max(...turns).toFixed(3));
 }
 for(const {maxDip,viewport,last,turns,initial} of series){
  assert.ok(turns.every(t=>Math.abs(t-3)<.01),'three complete revolutions');
  assert.ok(last.every((p,i)=>Math.abs(p.r-initial[i]-.40)<.002),'controlled outward radius growth');
  assert.ok(maxDip<.005,'outward spiral should not repeatedly cut back toward center: '+JSON.stringify(viewport));
  assert.ok(last.every((p,i)=>Math.abs(p.r-series[0].last[i].r)<.002),'short-axis radius independent of aspect ratio');
 }
 console.log('PASS outward motion is smooth and geometrically consistent on portrait, square and landscape stages');
}finally{await browser?.close();await server.close();}
