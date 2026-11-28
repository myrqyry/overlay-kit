// Real Events iframe with editable alert templates and quote-only source data.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-event-templates-smoke',server:{host:'127.0.0.1',port:0},logLevel:'error'});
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
 await page.goto(base+'?eventDuration=30&eventMotion=none&eventExit=none');
 await page.locator('#edit-events').click();
 await page.locator('#events-preview[data-preview-ready=true]').waitFor();
 const frame=page.frameLocator('#events-preview');
 const send=async()=>page.evaluate(()=>{
  const frame=document.querySelector('#events-preview');
  frame.contentWindow.postMessage({type:'overlay-kit-event-preview',signal:{
   schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'test'},
   event:{type:'cheer',id:'template-test',occurredAtMs:Date.now(),receivedAtMs:Date.now()},
   actor:{platform:'twitch',username:'fox',displayName:'Fox'},measurements:{bits:42},
   message:{id:'quote',text:'<img src=x> Great stream!'}
  }},location.origin);
 });
 // Start with no live preview seed: source URL remains immutable, so reload a
 // same-origin isolated preview with live disabled before sending the fixture.
 await page.evaluate(()=>{const f=document.querySelector('#events-preview');const u=new URL(f.src);u.searchParams.set('live','0');f.dataset.previewReady='false';f.src=u.href;});
 await page.locator('#events-preview[data-preview-ready=true]').waitFor();
 await frame.locator('.overlay-events').waitFor({state:'attached'});
 await send();
 const card=frame.locator('.overlay-event-alert[data-event-type=cheer]');
 await card.waitFor();await card.evaluate(el=>window.templateCard=el);
 await page.locator('#search-options').fill('Alert text templates');
 const field=page.locator('#opt-eventTemplates');
 await field.fill('cheer title = Hello {viewer}!\ncheer message = {bits} bits in {channel}');
 await field.dispatchEvent('change');
 await card.locator('.overlay-event-heading').getByText('Hello Fox!',{exact:true}).waitFor();
 assert.equal(await card.locator('.overlay-event-message').textContent(),'42 bits in garden');
 await page.locator('#search-options').fill('Viewer message quote');
 await page.locator('#opt-eventShowQuote').check();
 const quote=card.locator('.overlay-event-quote');await quote.waitFor();
 assert.equal(await quote.textContent(),'<img src=x> Great stream!');
 assert.equal(await quote.locator('img').count(),0);
 assert.ok(await card.evaluate(el=>window.templateCard===el));
 const url=new URL(await page.locator('#events-url').evaluate(el=>el.href));
 assert.equal(url.searchParams.get('eventQuote'),'1');
 assert.ok(url.searchParams.get('eventTemplates').includes('cheer title'));
 await page.locator('#search-options').fill('Alert text templates');
 await field.fill('cheer message = {count} viewers');
 await field.dispatchEvent('change');
 await card.locator('.overlay-event-message').getByText('Fox cheered 42 bits!',{exact:true}).waitFor();
 assert.equal(await source.locator('.overlay-event-alert').count(),0);
 assert.deepEqual(errors,[]);
 console.log({customTemplate:true,actualQuote:true,literalMarkup:true,missingFallback:true,sameCard:true,sourceIsolation:true,urlRoundTrip:true});
}finally{await browser?.close();await server.close();}
