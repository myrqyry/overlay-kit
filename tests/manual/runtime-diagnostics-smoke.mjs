// Production source pages, not a standalone mock of the monitor.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {preview} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const server=await preview({root,preview:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',args:['--no-sandbox']});
 for(const view of ['chat','wall','avatars','events']){
  const page=await browser.newPage({viewport:{width:640,height:360}}),errors=[],external=[];
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort();});
  await page.goto(origin+'/'+view+'.html?live=0');
  await page.waitForTimeout(150);
  assert.equal(await page.locator('.overlay-runtime-diagnostics').count(),0);
  await page.goto(origin+'/'+view+'.html?live=0&debug=1');
  const panel=page.locator('.overlay-runtime-diagnostics');
  await panel.waitFor();
  await page.waitForFunction(()=>document.querySelector('.overlay-runtime-diagnostics')?.textContent?.includes('callbacks/s'));
  const before=await panel.innerText();
  assert.match(before,/p50 .*p95 .*p99 /);
  assert.match(before,/Long tasks /);assert.match(before,/JS heap /);
  const bounds=await panel.boundingBox();
  assert.ok(bounds&&bounds.x>=0&&bounds.x+bounds.width<=640.5);
  assert.equal(await panel.evaluate(e=>e.parentElement===document.body&&getComputedStyle(e).pointerEvents==='none'),true);
  // A deliberate long main-thread task verifies the observed timing, not merely the HUD.
  if(view==='chat'){
   const supported=await page.evaluate(()=>PerformanceObserver.supportedEntryTypes.includes('longtask'));
   if(supported){
    await page.evaluate(()=>{setTimeout(()=>{const start=performance.now();while(performance.now()-start<150){}},100);});
    await page.waitForFunction(()=>/Long tasks [1-9]/.test(document.querySelector('.overlay-runtime-diagnostics')?.textContent??''),{},{timeout:4000});
    console.log('Long-task observation',await panel.innerText());
   }else assert.match(before,/Long tasks n\/a/);
  }
  console.log(view,before.replaceAll('\n',' | '));
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  assert.equal(await panel.count(),0);
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('PASS: four built sources; opt-in HUD, measured main-thread long task, no normal HUD, bounds and disposal');
}finally{await browser?.close();await new Promise(r=>server.httpServer.close(r));}
