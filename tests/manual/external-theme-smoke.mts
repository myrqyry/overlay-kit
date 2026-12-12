import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {preview} from 'vite';
import {EXTERNAL_THEME_PROVIDERS} from '../../src/broadcast-frames';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await preview({root,preview:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser:any;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true});
 const context=await browser.newContext({viewport:{width:1280,height:800},reducedMotion:'reduce'});
 const base=server.resolvedUrls!.local[0]!;
 const urls=Object.values(EXTERNAL_THEME_PROVIDERS).map(p=>p.url);
 let offline=false,corrupt=false;
 const requests:string[]=[];
 const errors:string[]=[];
 await context.route('**/*',async(r:any)=>{
  const u=r.request().url();
  if(u.startsWith(base))return r.continue();
  if(urls.includes(u)){requests.push(u);if(offline)return r.abort();if(corrupt)return r.fulfill({status:200,headers:{'access-control-allow-origin':'*'},body:'.container{background:red}'});return r.continue();}
  return r.abort();
 });
 const page=await context.newPage();page.on('pageerror',(e:Error)=>errors.push(e.message));
 await page.goto(base+'chat.html?preview=1&chatFrame=psone&background=100');
 await page.locator('.overlay-chat-message').first().waitFor();
 assert.equal(requests.length,0);
 for(const [id,top] of [['psone-css','rgb(13, 34, 137)'],['98-css','rgb(192, 192, 192)']] as const){
  const provider=EXTERNAL_THEME_PROVIDERS[id];
  await page.goto(base+'events.html?preview=1&eventDuration=30&eventFrame='+id);
  await page.waitForFunction(()=>['ready','fallback'].includes(document.body.dataset.broadcastProviderState??''),{},{timeout:12000});
  assert.equal(await page.locator('body').getAttribute('data-broadcast-provider-state'),'ready',id+' direct fetch and parse');
  const alert=page.locator('.overlay-event-alert').first();await alert.waitFor();
  const actual=await alert.evaluate((el:HTMLElement)=>({bg:getComputedStyle(el).backgroundImage,color:getComputedStyle(el).backgroundColor,shadow:getComputedStyle(el).boxShadow}));
  assert((actual.bg+' '+actual.color).includes(top),JSON.stringify(actual));
  assert.equal(requests.filter(u=>u===provider.url).length,1);
  // New document, network disabled: persistent browser cache is enough.
  offline=true;
  await page.goto(base+'chat.html?preview=1&chatFrame='+id+'&background=100&enter=none');
  await page.locator('body[data-broadcast-provider-state=ready]').waitFor({state:'attached',timeout:12000});
  assert.equal(requests.filter(u=>u===provider.url).length,1);
  const row=page.locator('.overlay-chat-message').first();await row.waitFor();
  const appearance=await row.evaluate((el:HTMLElement)=>({bg:getComputedStyle(el).backgroundImage,shadow:getComputedStyle(el).boxShadow,radius:getComputedStyle(el).borderRadius}));
  assert.notEqual(appearance.bg,'none');assert.notEqual(appearance.shadow,'none');
  console.log('PASS '+id+' upstream CORS, actual parsed event appearance, cached offline chat',JSON.stringify(actual),JSON.stringify(appearance));
  offline=false;
 }
 // Delete the cached bytes and simulate an incorrect response. Never apply it.
 await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('overlay-kit-css-provider-v1:')).forEach(k=>localStorage.removeItem(k)));
 corrupt=true;
 await page.goto(base+'events.html?preview=1&eventFrame=psone-css&eventDuration=30');
 await page.locator('body[data-broadcast-provider-state=fallback][data-broadcast-frame=psone]').waitFor({state:'attached',timeout:12000});
 assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('overlay-kit-css-provider-v1:'))),[]);
 assert.deepEqual(errors,[]);
 console.log('PASS hash mismatch leaves original local fallback and is not cached');
}finally{await browser?.close();await new Promise<void>((r,j)=>server.httpServer.close(e=>e?j(e):r()));}
