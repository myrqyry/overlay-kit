// Actual Events preview source and real editor component, no provider connections.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-event-threshold',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1280,height:800}});
 const page=await context.newPage(),ordinary=await context.newPage(),errors=[];
 for(const p of [page,ordinary])p.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];
 await ordinary.goto(base+'events.html?live=0');
 const fixture=base+'threshold-fixture.html';
 await page.route(fixture,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));
 await page.goto(fixture);
 await page.evaluate(async()=>{
  const {createEventOverridesEditor}=await import('/demo/event-overrides-editor.ts');
  const {sampleSocialSignal}=await import('/demo/sample-events.ts');
  const {normalizeOptions,writeOptions}=await import('/src/options.ts');
  const iframe=document.createElement('iframe');iframe.id='preview';iframe.style.cssText='width:800px;height:400px';
  const initial=JSON.stringify([{kind:'cheer',minCount:500,settings:{accent:'rose',durationMs:2500}}]);
  const settings=normalizeOptions({eventOverrides:initial,eventDuration:1,eventShowProgress:true,eventMotion:'none',eventExit:'none'});
  const send=(packet)=>iframe.contentWindow.postMessage(packet,location.origin);
  const editor=createEventOverridesEditor(value=>{
   settings.eventOverrides=value;window.saved=writeOptions(settings,'events');
   send({type:'overlay-kit-preview-settings',settings});
  },override=>{
   const signal=sampleSocialSignal(20,override.kind,override.tier);
   signal.measurements={bits:override.minCount};
   send({type:'overlay-kit-event-preview',signal,replace:true});
  });
  editor.setValue(initial);document.body.append(editor.element);
  window.send=send;
  await new Promise(resolve=>{iframe.onload=resolve;iframe.src='events.html?live=0&preview=1&'+writeOptions(settings,'events');document.body.append(iframe);});
  window.sample=(kind,id,bits,replace)=>send({type:'overlay-kit-event-preview',replace,signal:{...sampleSocialSignal(id,kind),measurements:{bits}}});
 });
 const frame=page.frameLocator('#preview');
 const bar=frame.locator('.overlay-event-progress');
 await page.getByLabel('Minimum bits').fill('800');
 await page.getByLabel('Minimum bits').dispatchEvent('change');
 const dwell=page.getByLabel('Alert dwell (ms)');
 await dwell.fill('3000');await dwell.dispatchEvent('change');
 await page.locator('.event-override-test').click();
 await frame.locator('.overlay-events[data-accent=rose] .overlay-event-alert[data-event-type=cheer]').waitFor();
 assert.equal(await bar.evaluate(e=>e.style.animationDuration),'3000ms');
 const saved=JSON.parse(new URLSearchParams(await page.evaluate(()=>window.saved)).get('overrides'));
 assert.equal(saved[0].minCount,800);assert.equal(saved[0].settings.durationMs,3000);
 await page.evaluate(()=>{window.send({type:'overlay-kit-event-control',action:'pause'});});
 await frame.locator('.overlay-event-progress[style*="paused"]').waitFor({state:'attached'});
 const fraction=await bar.evaluate(e=>e.style.transform);
 await page.waitForTimeout(3200);assert.equal(await bar.evaluate(e=>e.style.transform),fraction);
 await page.evaluate(()=>window.sample('cheer',21,799,false));
 await page.evaluate(()=>window.send({type:'overlay-kit-event-control',action:'skip'}));
 await page.evaluate(()=>window.send({type:'overlay-kit-event-control',action:'resume'}));
 await frame.locator('.overlay-events[data-accent=theme] .overlay-event-alert[data-event-type=cheer]').waitFor();
 assert.equal(await bar.evaluate(e=>e.style.animationDuration),'1000ms');
 await frame.locator('.overlay-event-alert').waitFor({state:'detached'});
 await page.evaluate(()=>window.send({type:'overlay-kit-event-control',action:'replay'}));
 await frame.locator('.overlay-event-alert[data-event-type=cheer]').waitFor();
 assert.equal(await bar.evaluate(e=>e.style.animationDuration),'1000ms');
 assert.equal(await ordinary.locator('.overlay-event-alert').count(),0);
 assert.deepEqual(errors,[]);
 console.log({editorRoundTrip:true,thresholdMatched:true,belowThresholdUsesBase:true,dwellMs:3000,pausePreserved:true,replay:true,sourceIsolation:true});
}finally{await browser?.close();await server.close();}
