import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-wall-environment',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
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
  const host=document.createElement('div');host.style.cssText='position:relative;width:600px;height:400px;overflow:hidden';document.body.append(host);
  const sim=createWallCollisions(host);sim.setMode('cohesion');sim.setEnvironment({wallWind:300,wallGravity:-400});sim.setEnabled(true);
  const el=document.createElement('div');el.style.cssText='position:absolute;width:28px;height:28px;background:coral;left:220px;top:220px';host.append(el);sim.track('a',el);
  const frame=()=>new Promise(requestAnimationFrame);
  try{
   const start=performance.now();while(performance.now()-start<650)await frame();
   const x=parseFloat(el.style.translate),y=parseFloat(el.style.translate.split(' ')[1]);
   return {x,y};
  }finally{sim.dispose();host.remove();}
 });
 console.log('wind/gravity real DOM displacement',result);assert.ok(result.x>15&&result.y< -20);
 await page.goto(origin+'?motion=float');await page.locator('#edit-wall').click();
 await page.locator('#wall-preview[data-preview-ready=true]').waitFor();
 await page.locator('#search-options').fill('Interactive field');await page.locator('#opt-wallField').selectOption('cohesion');await page.locator('#search-options').fill('');
 for(const [key,value] of [['wallWind','180'],['wallGravity','-240']]){
  await page.locator('#opt-'+key).evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}));},value);
 }
 await page.locator('#opt-wallRaidShockwave').check();
 await page.locator('#opt-wallShockwaveStrength').evaluate(e=>{e.value='2';e.dispatchEvent(new Event('change',{bubbles:true}));});
 const q=new URL(await page.locator('#wall-url').getAttribute('href'),page.url()).searchParams;
 for(const [key,value] of [['wallWind','180'],['wallGravity','-240'],['wallRaidShockwave','1'],['wallShockwaveStrength','2']])assert.equal(q.get(key),value);
 // Set neutral ambient forces, select collision so the velocity jump is measurable.
 for(const key of ['wallWind','wallGravity'])await page.locator('#opt-'+key).evaluate(e=>{e.value='0';e.dispatchEvent(new Event('change',{bubbles:true}));});
 await page.locator('#opt-motion').selectOption('collide');await page.locator('#opt-wallField').selectOption('none');
 const preview=page.frameLocator('#wall-preview').locator('body');
 await page.frameLocator('#wall-preview').locator('[data-wall-item]').first().waitFor();
 // Compare per-frame radial velocity just before and after clicking the actual Studio button.
 const samples=await preview.evaluate(async()=>{
  const raf=()=>new Promise(requestAnimationFrame);
  const items=Array.from(document.querySelectorAll('[data-wall-item]'));
  const pos=e=>{const r=e.getBoundingClientRect(),h=e.parentElement.getBoundingClientRect();return {x:r.left+r.width/2-h.left-h.width/2,y:r.top+r.height/2-h.top-h.height/2,w:h.width,h:h.height};};
  const selected=items.filter(e=>{const p=pos(e);return Math.hypot(p.x,p.y)>50&&Math.abs(p.x)<p.w/2-60&&Math.abs(p.y)<p.h/2-60;});
  const tracked=selected.length?selected:items;
  const sample=()=>tracked.map(pos);
  await raf();const a=sample();await raf();const b=sample();
  window.parent.document.querySelector('#wall-shockwave-test').click();
  let max=-Infinity;
  for(let i=0;i<12;i++){await raf();const c=sample();for(let j=0;j<c.length;j++){
   const p=b[j],d=Math.hypot(p.x,p.y);if(d<1)continue;
   const radial=((c[j].x-b[j].x)-(i+1)*(b[j].x-a[j].x))*p.x/d+((c[j].y-b[j].y)-(i+1)*(b[j].y-a[j].y))*p.y/d;
   max=Math.max(max,radial);
  }}
  return {tracked:tracked.length,max};
 });
 console.log('Studio synthetic raid radial displacement above baseline',samples);
 assert.ok(samples.tracked>0&&samples.max>8);
 assert.deepEqual(errors,[]);
 console.log('PASS environment actual renderer, source URL and Studio raid preview');
}finally{await browser?.close();await server.close();}
