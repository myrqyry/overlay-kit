import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-trigger-aspect',server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try{
 await server.listen();const base=server.resolvedUrls.local[0];
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 await page.route('**/aspect-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body><main id="overlay-root"></main></body></html>'}));
 await page.route('https://example.invalid/**',r=>{
  const width=r.request().url().includes('wide')?120:r.request().url().includes('tall')?20:40;
  return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="40"><rect width="100%" height="100%" fill="#87c9aa"/></svg>'});
 });
 await page.goto(base+'aspect-fixture');
 const effects=await page.evaluate(async()=>{
  const {createTriggerPresentation}=await import('/src/trigger-presentation.ts');
  const {WALL_SPECTACLES}=await import('/src/wall-spectacles.ts');
  const p=createTriggerPresentation(document.querySelector('#overlay-root'));
  window.showAspectCue=effect=>p.show({effect,label:effect,key:effect,durationMs:6000,artwork:['https://example.invalid/wide.svg','https://example.invalid/square.svg','https://example.invalid/tall.svg']});
  return [...WALL_SPECTACLES,'confetti','rain'];
 });
 for(const viewport of [{width:1280,height:720},{width:450,height:800}]){
  await page.setViewportSize(viewport);
  for(const effect of effects){
   await page.evaluate(effect=>window.showAspectCue(effect),effect);
   await page.waitForFunction(()=>{const imgs=[...document.querySelectorAll('.overlay-trigger-scene img')];return imgs.length&&imgs.every(img=>img.complete&&img.naturalWidth>0&&img.closest('[data-artwork=ready]'));});
   const sizes=await page.locator('.overlay-trigger-scene img').evaluateAll(imgs=>imgs.map(img=>{
    const s=getComputedStyle(img),p=img.parentElement,style=getComputedStyle(p);
    return {w:parseFloat(s.width),h:parseFloat(s.height),parentW:parseFloat(style.width),parentH:parseFloat(style.height),ratio:img.naturalWidth/img.naturalHeight,center:img.offsetLeft+img.offsetWidth/2+(s.translate==='none'?0:parseFloat(s.translate)/100*img.offsetWidth)};
   }));
   for(const a of sizes){
    assert.ok(Math.abs(a.w/a.h-a.ratio)<.02,effect+' intrinsic aspect ratio '+JSON.stringify(a));
    assert.ok(Math.abs(a.h-a.parentH)<.1,effect+' full intended height');
    assert.ok(Math.abs(a.center-a.parentW/2)<1.5,effect+' artwork remains centered '+JSON.stringify(a));
   }
  }
 }
 console.log('PASS: full-height, centered wide/square/tall artwork across all 22 spectacles, confetti and rain at both orientations');
}finally{await browser?.close();await server.close();}
