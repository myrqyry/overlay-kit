import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-fountain-path',server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try{
 await server.listen();const base=server.resolvedUrls.local[0];
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage();
 await page.route('**/fountain-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body><main id="overlay-root"></main></body></html>'}));
 await page.goto(base+'fountain-fixture');
 await page.evaluate(async()=>{
  const {createTriggerPresentation}=await import('/src/trigger-presentation.ts');
  const p=createTriggerPresentation(document.querySelector('#overlay-root'));
  p.show({effect:'fountain',label:'Fountain',key:'!fountain',durationMs:6000});
 });
 await page.waitForFunction(()=>document.querySelectorAll('.overlay-spectacle-path[data-artwork=ready]').length===36);
 const inspect=async(t)=>page.locator('.overlay-spectacle-path').evaluateAll((es,t)=>es.map(e=>{
  const a=e.getAnimations()[0],timing=a.effect.getTiming();a.pause();a.currentTime=Number(timing.delay)+Number(timing.duration)*t;
  const r=e.getBoundingClientRect(),x=r.x+r.width/2-innerWidth/2,y=r.y+r.height/2-innerHeight*.94;
  const m=new DOMMatrix(getComputedStyle(e).transform);
  return {x,y,r:Math.hypot(x,y)/Math.min(innerWidth,innerHeight),scale:Math.hypot(m.a,m.b),opacity:Number(getComputedStyle(e).opacity),delay:Number(timing.delay),duration:Number(timing.duration)};
 }),t);

 for(const viewport of [{width:1280,height:720},{width:450,height:800}]){
  await page.setViewportSize(viewport);
  const a=await inspect(0),b=await inspect(.25),c=await inspect(.5),d=await inspect(.75),e=await inspect(1);
  assert.ok(a.every(p=>Math.abs(p.x)<1&&Math.abs(p.y)<1&&p.opacity===0),'common invisible nozzle');
  assert.ok(new Set(a.map(p=>p.delay)).size>=6,'repeated timed emission');
  assert.ok(a.every(p=>p.delay+p.duration<=6000),'all flights finish within cue');
  assert.ok(e.every(p=>Math.abs(p.y)<1&&p.opacity===0),'return to floor, invisible');
  assert.ok(c.every((p,i)=>p.y< -viewport.height*.43&&Math.abs(b[i].y-p.y*.75)<2&&Math.abs(d[i].y-p.y*.75)<2),'parabolic arcs, gravity rather than angular path');
  assert.ok(c.every((p,i)=>Math.abs(b[i].x-e[i].x*.25)<1&&Math.abs(p.x-e[i].x*.5)<1&&Math.abs(d[i].x-e[i].x*.75)<1),'continuous horizontal velocity');
  assert.ok([a,b,c,d,e].every(samples=>samples.every(p=>Math.abs(p.scale-1)<.002)),'constant full-size art');
  assert.ok(Math.min(...e.map(p=>p.x))< -viewport.width*.3&&Math.max(...e.map(p=>p.x))>viewport.width*.3,'wide symmetric fountain');
  assert.ok(Math.min(...e.map(p=>Math.abs(p.x)))<viewport.width*.1,'tall narrow central jets');
  const mid=await page.locator('.overlay-spectacle-path').evaluateAll(es=>es.map(el=>{
   const a=el.getAnimations()[0];a.pause();a.currentTime=2700;
   const r=el.getBoundingClientRect();
   return {x:r.x+r.width/2,y:r.y+r.height/2,opacity:Number(getComputedStyle(el).opacity)};
  }));
  const visible=mid.filter(p=>p.opacity>.15);
  assert.ok(visible.length>=24,'continuous plume, not a single burst');
  assert.ok(Math.max(...visible.map(p=>p.y))-Math.min(...visible.map(p=>p.y))>viewport.height*.35,'simultaneous rising and falling arcs');
  for(const t of [.09375,.21875,.40625,.65625,.90625]){
   const points=await inspect(t);
   assert.ok(points.every((p,i)=>Math.abs(p.y-c[i].y*4*t*(1-t))<viewport.height*.004),'curved motion between authored samples');
  }
  if(process.env.FOUNTAIN_GALLERY){
   await page.locator('.overlay-spectacle-path').evaluateAll(es=>es.forEach(el=>{el.getAnimations()[0].currentTime=2700;}));
   await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.overlay-trigger-scene')).opacity)>.95);
   await page.screenshot({path:resolve(process.env.FOUNTAIN_GALLERY,'fountain-'+viewport.width+'.png')});
  }
  console.log('PASS fountain ballistic geometry and continuous plume',viewport,visible.length);
 }
}finally{await browser?.close();await server.close();}
