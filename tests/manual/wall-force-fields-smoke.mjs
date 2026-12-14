// Actual browser geometry and Studio-to-preview configuration, no external services.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-wall-force-fields',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const origin=server.resolvedUrls.local[0];
 await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 await page.goto(origin+'wall.html?live=0');
 const result=await page.evaluate(async()=>{
  const {createWallCollisions}=await import('/src/wall-collisions.ts');
  const fixtures=['magnetic','repel','vortex','cohesion'].map(mode=>{
   const host=document.createElement('div');host.style.cssText='position:relative;display:inline-block;width:600px;height:400px;overflow:hidden';
   document.body.append(host);
   const sim=createWallCollisions(host);sim.setMode(mode);sim.setForceSettings({wallFieldStrength:2,wallFieldRadius:300});sim.setEnabled(true);
   const elements=[100,220].map((x,i)=>{const e=document.createElement('div');e.style.cssText='position:absolute;width:28px;height:28px;background:coral;left:'+x+'px;top:186px';host.append(e);sim.track('body'+i,e);return e;});
   const measure=()=>elements.map(e=>{const r=e.getBoundingClientRect(),h=host.getBoundingClientRect();return {x:r.left-h.left,y:r.top-h.top};});
   return {mode,sim,host,elements,measure,start:measure(),samples:[]};
  });
  try{
   const start=performance.now();while(performance.now()-start<1300){await new Promise(requestAnimationFrame);for(const f of fixtures)f.samples.push(f.measure());}
   const out={};for(const f of fixtures){const distance=p=>Math.hypot(p[1].x-p[0].x,p[1].y-p[0].y);const last=f.samples.at(-1);
    out[f.mode]={start:distance(f.start),min:Math.min(...f.samples.map(distance)),max:Math.max(...f.samples.map(distance)),last:distance(last),first:last[0],bounds:f.samples.every(p=>p.every(e=>e.x>=-.1&&e.y>=-.1&&e.x+28<=600.1&&e.y+28<=400.1))};
    f.sim.setEnabled(false);out[f.mode].cleared=f.elements.every(e=>e.style.translate==='');
   }return out;
  }finally{for(const f of fixtures){f.sim.dispose();f.host.remove();}}
 });
 console.log(result);
 assert.ok(result.magnetic.min<90&&result.repel.max>150&&result.cohesion.min<100&&result.cohesion.last>20);
 assert.ok(result.vortex.first.y<160);
 for(const r of Object.values(result))assert.ok(r.bounds&&r.cleared);
 await page.goto(origin+'?motion=float');await page.locator('#edit-wall').click();
 await page.locator('#wall-preview[data-preview-ready=true]').waitFor();
 await page.locator('#search-options').fill('Interactive field');
 const field=page.locator('#opt-wallField');await field.selectOption('magnetic');
 await page.locator('#search-options').fill('');
 const preview=page.frameLocator('#wall-preview').locator('body');
 await preview.evaluate(()=>{window.fieldSettings=[];window.addEventListener('message',e=>{if(e.data?.type==='overlay-kit-preview-settings')window.fieldSettings.push(e.data.settings);});});
 for(const [key,value] of [['wallFieldStrength','1.75'],['wallFieldRadius','350']]){
  await page.locator('#opt-'+key).evaluate((e,value)=>{e.value=value;e.dispatchEvent(new Event('change',{bubbles:true}));},value);
 }
 for(const mode of ['repel','vortex','cohesion']){
  await field.selectOption(mode);
  const q=new URL(await page.locator('#wall-url').getAttribute('href'),page.url()).searchParams;
  assert.equal(q.get('wallField'),mode);assert.equal(q.get('wallFieldStrength'),'1.75');assert.equal(q.get('wallFieldRadius'),'350');
  await preview.evaluate((_,mode)=>new Promise((resolve,reject)=>{const start=performance.now();const check=()=>{const s=window.fieldSettings.at(-1);if(s?.wallField===mode&&s.wallFieldStrength===1.75&&s.wallFieldRadius===350)resolve();else if(performance.now()-start>3000)reject(Error('Missing field settings '+mode));else requestAnimationFrame(check);};check();}),mode);
 }
 await page.locator('#inspector-test').click();await page.locator('#send-burst').evaluate(e=>e.click());
 const item=page.frameLocator('#wall-preview').locator('[data-wall-item]').first();await item.waitFor();
 await item.evaluate(e=>new Promise((resolve,reject)=>{const start=performance.now();const check=()=>{if(e.dataset.motion==='still'&&e.style.translate.includes('px'))resolve();else if(performance.now()-start>3000)reject(Error('No physical preview position'));else requestAnimationFrame(check);};check();}));
 await page.locator('#inspector-design').click();await field.selectOption('none');
 await item.evaluate(e=>new Promise((resolve,reject)=>{const start=performance.now();const check=()=>{if(e.dataset.motion==='float'&&e.style.translate==='')resolve();else if(performance.now()-start>3000)reject(Error('Original motion not restored'));else requestAnimationFrame(check);};check();}));
 assert.deepEqual(errors,[]);console.log('PASS: physical field geometry, bounds, cleanup, Studio controls, URL and live preview restoration');
}finally{await browser?.close();await server.close();}
