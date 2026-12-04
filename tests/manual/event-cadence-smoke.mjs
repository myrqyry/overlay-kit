// Real Studio preview, live source isolation, native DOM removal/arrival timing.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-event-cadence',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-background-timer-throttling']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),errors=[];
 const page=await context.newPage(),source=await context.newPage();
 for(const p of [page,source])p.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];await source.goto(base+'events.html?live=0');
 await page.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:false,avatars:false,events:true})));
 await page.goto(base+'?eventDuration=1&eventMotion=none&eventExit=fade&eventExitMs=300');await page.locator('#edit-events').click();
 await page.locator('#events-preview[data-preview-ready=true]').waitFor();
 await page.locator('#search-options').fill('Suppress repeat follows');await page.locator('#opt-eventDedupeFollows').check();
 await page.locator('#search-options').fill('Inter-alert quiet gap');await page.locator('#opt-eventGapMs').evaluate(el=>{el.value='700';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await page.locator('#search-options').fill('Prioritize milestone');await page.locator('#opt-eventPriority').check();
 const url=new URL(await page.locator('#events-url').evaluate(el=>el.href));
 assert.equal(url.searchParams.get('eventGapMs'),'700');assert.equal(url.searchParams.get('eventDedupeFollows'),'1');
 await page.evaluate(()=>{
  const f=document.querySelector('#events-preview'),doc=f.contentDocument,w=f.contentWindow;
  window.cadenceTimeline=[];
  let prev=null;
  const capture=()=>{
   const c=doc.querySelector('.overlay-event-alert');
   const next=c?c.querySelector('.overlay-event-message')?.textContent:null;
   if(next!==prev){window.cadenceTimeline.push({at:performance.now(),message:next});prev=next;}
  };
  new w.MutationObserver(capture).observe(doc.querySelector('.overlay-events'),{childList:true,subtree:true});capture();
  const send=(type,id,actorId,name,replace=false)=>w.postMessage({type:'overlay-kit-event-preview',replace,signal:{schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'test'},event:{type,id,occurredAtMs:Date.now(),receivedAtMs:Date.now()},actor:{platform:'twitch',id:actorId,username:name,displayName:name},measurements:{count:42}}},location.origin);
  send('follow','one','a','First',true);
  send('follow','repeat','a','Duplicate');
  send('follow','two','b','Second');
  send('raid','raid','c','Raid');
 });
 const card=page.frameLocator('#events-preview').locator('.overlay-event-alert');
 await card.getByText('First followed the channel!',{exact:true}).waitFor();
 await card.getByText('Raid raided with 42 viewers!',{exact:true}).waitFor();
 await card.getByText('Second followed the channel!',{exact:true}).waitFor();
 const timeline=await page.evaluate(()=>window.cadenceTimeline);
 const first=timeline.findIndex(e=>e.message==='First followed the channel!');
 const events=timeline.slice(first);
 assert.deepEqual(events.filter(e=>e.message).map(e=>e.message),['First followed the channel!','Raid raided with 42 viewers!','Second followed the channel!']);
 assert.equal(events[1].message,null);assert.equal(events[3].message,null);
 const gaps=[events[2].at-events[1].at,events[4].at-events[3].at];
 assert.ok(gaps.every(g=>g>=680&&g<1600),JSON.stringify(gaps));
 assert.equal(await source.locator('.overlay-event-alert').count(),0);
 assert.deepEqual(errors,[]);
 console.log({order:events.filter(e=>e.message).map(e=>e.message),measuredQuietGapsMs:gaps,duplicateSuppressed:true,priorityRetained:true,sourceIsolation:true,urlRoundTrip:true});
}finally{await browser?.close();await server.close();}
