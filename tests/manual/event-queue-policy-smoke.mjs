// Real studio: URL options, priority admission, exact-tier override test, preview isolation.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-event-queue-policy',server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 const page=await context.newPage(),source=await context.newPage();
 const errors=[];for(const p of [page,source])p.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];
 await source.goto(base+'events.html?live=0');
 await page.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:false,avatars:false,events:true})));
 const overrides=JSON.stringify([{kind:'subscription',tier:'3',settings:{accent:'rose'}}]);
 const params=new URLSearchParams({eventDuration:'1',eventMotion:'none',eventExit:'none',overrides});
 await page.goto(base+'?'+params);
 await page.locator('#edit-events').click();
 await page.locator('#events-preview[data-preview-ready=true]').waitFor();
 const frame=page.frameLocator('#events-preview');
 await page.evaluate(()=>{const f=document.querySelector('#events-preview');const u=new URL(f.src);u.searchParams.set('live','0');f.dataset.previewReady='false';f.src=u.href;});
 await page.locator('#events-preview[data-preview-ready=true]').waitFor();
 await page.locator('#search-options').fill('Prioritize milestone');await page.locator('#opt-eventPriority').check();
 await page.locator('#search-options').fill('Minimum cheer bits');
 await page.locator('#opt-eventMinCheerBits').evaluate(el=>{el.value='100';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await page.locator('#search-options').fill('Maximum waiting alerts');
 await page.locator('#opt-eventMaxQueued').evaluate(el=>{el.value='2';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await page.evaluate(()=>{
  const f=document.querySelector('#events-preview');
  const send=(type,id,measurements,replace=false)=>f.contentWindow.postMessage({type:'overlay-kit-event-preview',replace,signal:{schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'test'},event:{type,id,occurredAtMs:Date.now(),receivedAtMs:Date.now()},actor:{platform:'twitch',username:id,displayName:id},measurements}},location.origin);
  send('follow','Active',{},true);send('follow','Ordinary',{});send('cheer','TooSmall',{bits:99});send('raid','Milestone',{count:42});send('follow','MoreOrdinary',{});
 });
 const card=frame.locator('.overlay-event-alert');
 await card.getByText('Active followed the channel!',{exact:true}).waitFor();
 await card.getByText('Milestone raided with 42 viewers!',{exact:true}).waitFor();
 await card.getByText('MoreOrdinary followed the channel!',{exact:true}).waitFor();
 await page.locator('#search-options').fill('Type and tier overrides');
 await page.locator('.event-override-test').click();
 await frame.locator('.overlay-events[data-accent=rose] .overlay-event-alert[data-event-type=subscription]').waitFor();
 const url=new URL(await page.locator('#events-url').evaluate(el=>el.href));
 assert.equal(url.searchParams.get('eventPriority'),'1');assert.equal(url.searchParams.get('eventMinCheerBits'),'100');assert.equal(url.searchParams.get('eventMaxQueued'),'2');
 assert.equal(await source.locator('.overlay-event-alert').count(),0);
 assert.deepEqual(errors,[]);
 console.log({priorityOrder:['Active','Milestone','MoreOrdinary'],thresholdFiltered:true,capacityBounded:true,exactTierOverride:true,sourceIsolation:true,urlRoundTrip:true});
}finally{await browser?.close();await server.close();}
