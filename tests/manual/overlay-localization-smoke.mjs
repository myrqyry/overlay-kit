// Actual Studio controls, retained preview cards/rows and source URL isolation.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-overlay-localization',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),errors=[];
 const page=await context.newPage(),ordinary=await context.newPage();
 for(const p of [page,ordinary])p.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];
 await ordinary.goto(base+'events.html?live=0');
 await page.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:true,avatars:false,events:true})));
 await page.goto(base+'?eventDuration=30&eventMotion=none&eventExit=none&eventProgress=1&timestamps=1&timestampFormat=relative&ttl=120');
 await page.locator('#edit-events').click();await page.locator('#events-preview[data-preview-ready=true]').waitFor();
 await page.locator('#search-options').fill('Alert language');await page.locator('#opt-eventLocale').selectOption('ja');
 const frame=page.frameLocator('#events-preview');
 await page.evaluate(()=>{
  const f=document.querySelector('#events-preview');
  f.contentWindow.postMessage({type:'overlay-kit-event-preview',replace:true,signal:{schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'test'},event:{type:'raid',id:'locale-raid',occurredAtMs:Date.now(),receivedAtMs:Date.now()},actor:{platform:'twitch',username:'fox',displayName:'Fox'},measurements:{count:2500}}},location.origin);
 });
 const card=frame.locator('.overlay-event-alert[data-event-type=raid]');
 await card.getByText('レイド',{exact:true}).waitFor();
 assert.match(await card.locator('.overlay-event-message').textContent(),/Fox.*2,500/);
 await card.evaluate(el=>window.localeCard=el);
 const progress=card.locator('.overlay-event-progress');await progress.evaluate(el=>window.localeProgress=el);
 await page.locator('#opt-eventLocale').selectOption('de');
 await card.getByText('Eingehender Raid',{exact:true}).waitFor();
 assert.match(await card.locator('.overlay-event-message').textContent(),/2\.500/);
 assert.ok(await card.evaluate(el=>el===window.localeCard&&el.querySelector('.overlay-event-progress')===window.localeProgress));
 assert.equal(new URL(await page.locator('#events-url').evaluate(el=>el.href)).searchParams.get('eventLocale'),'de');
 await page.locator('#edit-chat').click();await page.locator('#chat-preview[data-preview-ready=true]').waitFor();
 await page.locator('#search-options').fill('Timestamp language');await page.locator('#opt-chatTimestampLocale').selectOption('ja');
 await page.evaluate(()=>{
  const f=document.querySelector('#chat-preview');
  f.contentWindow.postMessage({type:'overlay-kit-simulated-chat',message:{id:'locale-chat',sourceId:'preview:simulator',timestamp:Date.now()-61000,platform:'twitch',user:{name:'Fox',badges:[]},parts:[{type:'text',text:'hello'}]}},location.origin);
 });
 const row=page.frameLocator('#chat-preview').locator('[data-message-id="locale-chat"]');
 await row.locator('time').waitFor();
 const expected=locale=>new Intl.RelativeTimeFormat(locale,{numeric:'auto',style:'short'}).format(-1,'minute');
 assert.equal(await row.locator('time').textContent(),expected('ja'));
 await row.evaluate(el=>window.localeContent=el.querySelector('.overlay-message-content'));
 await page.locator('#opt-chatTimestampLocale').selectOption('fr');
 await row.locator('time').filter({hasText:expected('fr')}).waitFor();
 assert.ok(await row.evaluate(el=>el.querySelector('.overlay-message-content')===window.localeContent));
 await page.waitForTimeout(1100);assert.equal(await row.locator('time').textContent(),expected('fr'));
 assert.equal(new URL(await page.locator('#chat-url').evaluate(el=>el.href)).searchParams.get('chatTimestampLocale'),'fr');
 assert.equal(await ordinary.locator('.overlay-event-alert').count(),0);
 assert.deepEqual(errors,[]);
 console.log({studioLanguages:true,alertThousands:true,retainedCardAndProgress:true,relativeClock:true,retainedMessage:true,urlRoundTrip:true,sourceIsolation:true});
}finally{await browser?.close();await server.close();}
