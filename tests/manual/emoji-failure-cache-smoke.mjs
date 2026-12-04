// Real browser source, intercepted static artwork requests, no live accounts or CDN dependency.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-emoji-failure',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:800,height:600}});
 await context.addInitScript(()=>{
   const original=performance.now.bind(performance);
   window.emojiClockOffset=0;
   Object.defineProperty(performance,'now',{value:()=>original()+window.emojiClockOffset});
 });
 let recovered=false;
 const counts={twemoji:0,openmoji:0};
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle cx="12" cy="12" r="11" fill="#facb47"/></svg>';
 await context.route('https://cdn.jsdelivr.net/**',async route=>{
   const url=route.request().url();
   const kind=url.includes('twemoji@')?'twemoji':url.includes('openmoji@')?'openmoji':null;
   if(!kind)return route.abort();
   counts[kind]++;
   if(kind==='twemoji'&&!recovered)return route.fulfill({status:404,headers:{'cache-control':'no-store'},body:'missing'});
   return route.fulfill({status:200,contentType:'image/svg+xml',headers:{'cache-control':'no-store'},body:svg});
 });
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]+'chat.html?live=0&emoji=twemoji&enter=none&ttl=120&names=0&badges=0');
 await page.locator('#overlay-root').waitFor({state:'attached'});
 const send=async(id)=>page.evaluate(id=>{
   const bc=new BroadcastChannel('myrqyry-overlay-kit-v1');
   bc.postMessage({type:'message',message:{id,timestamp:Date.now(),platform:'twitch',user:{name:'moss',badges:[]},parts:[{type:'text',text:'hello 🫠'}]}});
   bc.close();
 },id);
 const fallback=async id=>page.waitForFunction(id=>{
   const c=document.querySelector('[data-message-id="'+id+'"] .overlay-message-content');
   return c?.textContent==='hello 🫠'&&!c.querySelector('img[data-unicode-emoji]');
 },id,{timeout:5000});
 await send('failed-first');await fallback('failed-first');
 assert.equal(counts.twemoji,1);
 for(let i=0;i<25;i++)await send('repeat-'+i);
 await fallback('repeat-24');
 assert.equal(counts.twemoji,1);
 // Both renderers share the module cache inside one browser realm.
 const isolated=await page.evaluate(async()=>{
   const {createEmojiNode}=await import('/src/emoji-service.ts');
   const {createEmoteArtwork}=await import('/src/renderers.ts');
   const wall=createEmoteArtwork({id:'unicode:x',code:'🫠',provider:'unicode-emoji',emojiService:'twemoji',url:'',overlays:[],modifiers:[]});
   document.body.append(wall);
   const alternative=createEmojiNode('🫠','openmoji');document.body.append(alternative);
   return {wallText:wall.textContent,wallImage:!!wall.querySelector('img'),otherImage:alternative instanceof HTMLImageElement};
 });
 assert.deepEqual(isolated,{wallText:'🫠',wallImage:false,otherImage:true});
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('img[data-unicode-emoji="openmoji"]')).some(img=>img.complete&&img.naturalWidth>0));
 assert.equal(counts.openmoji,1);assert.equal(counts.twemoji,1);
 recovered=true;
 await page.evaluate(()=>window.emojiClockOffset+=300001);
 await send('recovered');
 await page.waitForFunction(()=>{const img=document.querySelector('[data-message-id="recovered"] img[data-unicode-emoji]');return img?.complete&&img.naturalWidth>0;},null,{timeout:5000});
 assert.equal(counts.twemoji,2);
 assert.deepEqual(errors,[]);
 console.log({failedRequests:1,subsequentFallbackMessages:25,wallFallback:true,alternateProviderLoaded:true,recoveryRequest:1,noPageErrors:true});
}finally{await browser?.close();await server.close();}
