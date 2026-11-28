// Real studio -> preview postMessage path; preserve in-flight typing and DOM.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-appearance-smoke',server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]+'?letterEnter=typewriter&letterEnterMs=1200&font=20&ttl=120&enter=none');
 await page.locator('#edit-chat').click();
 await page.locator('#chat-preview[data-preview-ready=true]').waitFor();
 const frame=page.frameLocator('#chat-preview');
 await page.locator('#search-options').fill('font');
 const font=page.locator('#opt-font');
 await font.waitFor();
 await page.evaluate(()=>{
   const channel=new BroadcastChannel('myrqyry-overlay-kit-v1');
   channel.postMessage({type:'message',message:{id:'appearance-smoke',timestamp:Date.now(),platform:'twitch',
    user:{name:'moss',badges:[]},parts:[{type:'text',text:'This long message keeps typing smoothly while the font size changes. The actual DOM must survive.'}]}});
   channel.close();
 });
 const row=frame.locator('[data-message-id=appearance-smoke]');
 await row.locator('.overlay-typewriter-caret').waitFor();
 const before=await row.evaluate(el=>{
   const caret=el.querySelector('.overlay-typewriter-caret');
   window.appearanceProbe={row:el,caret,content:el.querySelector('.overlay-message-content')};
   return {index:Number(caret.previousElementSibling.style.getPropertyValue('--letter-index')),font:el.style.fontSize};
 });
 await font.evaluate(el=>{el.value='34';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await row.evaluate(el=>new Promise((resolve,reject)=>{
  const start=performance.now();
  const check=()=>{if(el.style.fontSize==='34px')resolve();else if(performance.now()-start>3000)reject(Error('font update did not arrive'));else requestAnimationFrame(check);};check();
 }));
 const after=await row.evaluate(el=>{
   const caret=el.querySelector('.overlay-typewriter-caret');
   return {sameRow:window.appearanceProbe.row===el,sameContent:window.appearanceProbe.content===el.querySelector('.overlay-message-content'),
     sameCaret:window.appearanceProbe.caret===caret,index:Number(caret?.previousElementSibling?.style.getPropertyValue('--letter-index')),
     font:el.style.fontSize,computedFont:getComputedStyle(el).fontSize};
 });
 await page.waitForTimeout(400);
 const later=await row.evaluate(el=>Number(el.querySelector('.overlay-typewriter-caret')?.previousElementSibling?.style.getPropertyValue('--letter-index')));
 console.log({before,after,later});
 assert.equal(before.font,'20px');assert.equal(after.font,'34px');assert.equal(after.computedFont,'34px');
 assert.ok(after.sameRow&&after.sameContent&&after.sameCaret);assert.ok(after.index>=before.index&&later>after.index);
 assert.deepEqual(errors,[]);
}finally{await browser?.close();await server.close();}
