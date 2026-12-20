// Actual Studio editor and source preview, with synthetic social signals only.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-editorial-events',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const base=server.resolvedUrls.local[0];
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:false,avatars:false,events:true})));
 await page.goto(base+'?eventDuration=30&eventMotion=none&eventExit=none');
 await page.locator('#edit-events').click();
 await page.locator('#events-preview[data-preview-ready=true]').waitFor();
 await page.evaluate(()=>{const f=document.querySelector('#events-preview');const u=new URL(f.src);u.searchParams.set('live','0');f.dataset.previewReady='false';f.src=u.href;});
 await page.locator('#events-preview[data-preview-ready=true]').waitFor();
 await page.locator('#inspector-design').click();
 await page.locator('#search-options').fill('Appearance');
 await page.locator('#opt-eventStyle').selectOption('editorial-print');
 const frame=page.frameLocator('#events-preview');
 const send=async(type,index,count)=>page.evaluate(({type,index,count})=>{
  document.querySelector('#events-preview').contentWindow.postMessage({type:'overlay-kit-event-preview',replace:true,signal:{schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'Garden',origin:'test'},actor:{platform:'twitch',username:'papermoon',displayName:'PaperMoon'},event:{type,id:'editorial-'+index,occurredAtMs:1,receivedAtMs:1},...(count===null?{}:{measurements:{count}})}},location.origin);
 },{type,index,count});
 const card=frame.locator('.overlay-event-alert');
 for(const [index,type,kind,count] of [[1,'subscription','membership',null],[2,'raid','gazette',42],[3,'gift-subscription','post',3]]){
  await send(type,index,count);
  await frame.locator('[data-editorial-artwork='+kind+']').waitFor();
  assert.match(await card.locator('.overlay-event-message').textContent(),/PaperMoon/);
  assert.equal(await card.evaluate(el=>getComputedStyle(el).display),'grid');
  assert.equal(await card.evaluate(el=>getComputedStyle(el,'::before').backgroundColor),kind==='post'?'rgb(255, 246, 226)':'rgb(246, 233, 207)');
  if(kind==='gazette'){
   const layout=await card.evaluate(el=>{const mast=el.querySelector('[data-editorial-part=mast]').getBoundingClientRect(),flags=el.querySelector('[data-editorial-part=pennants]').getBoundingClientRect(),heading=el.querySelector('.overlay-event-heading').getBoundingClientRect();return {mastWidth:mast.width,flagsWidth:flags.width,flagsTop:flags.top,mastBottom:mast.bottom,headingTop:heading.top,flagsBottom:flags.bottom}});
   assert.ok(layout.mastWidth>300&&Math.abs(layout.mastWidth-layout.flagsWidth)<2&&layout.flagsTop>=layout.mastBottom-1&&layout.headingTop>=layout.flagsBottom-1,JSON.stringify(layout));
  }
  if(count!==null)assert.equal(await card.locator('[data-editorial-count]').textContent(),String(count));
  if(process.env.EDITORIAL_CAPTURE==='1')await card.screenshot({path:'/tmp/overlay-editorial-'+kind+'.png'});
 }
 await card.evaluate(el=>window.editorialCard=el);
 await page.locator('#opt-eventStyle').selectOption('soft');
 await frame.locator('.overlay-events[data-style=soft]').waitFor();
 assert.equal(await card.evaluate(el=>el===window.editorialCard),true);
 assert.equal(await card.locator('[data-editorial-part]').count(),0);
 await page.locator('#opt-eventStyle').selectOption('editorial-print');
 await frame.locator('[data-editorial-artwork=post]').waitFor();
 assert.equal(await card.evaluate(el=>el===window.editorialCard),true);
 await send('follow',4,null);await frame.locator('.overlay-event-alert[data-event-type=follow]').waitFor();
 assert.equal(await card.locator('[data-editorial-part]').count(),0);
 assert.equal(await frame.locator('.overlay-events').getAttribute('data-style'),'soft');
 // Separate compact browser-source preview, using the normal portable URL parser.
 const small=await browser.newPage({viewport:{width:320,height:240},reducedMotion:'reduce'});
 small.on('pageerror',error=>errors.push(error.message));
 await small.goto(base+'events.html?preview=1&live=0&eventStyle=editorial-print&eventDuration=30');
 for(const [type,kind] of [['subscription','membership'],['raid','gazette'],['gift-subscription','post']]){
  await small.evaluate(type=>window.postMessage({type:'overlay-kit-event-preview',replace:true,signal:{schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'Garden',origin:'test'},actor:{platform:'twitch',username:'verylongname',displayName:'Long_Channel_Name_With_Many_Letters'},event:{type,id:'compact-'+type,occurredAtMs:1,receivedAtMs:1},measurements:{count:12345}}},location.origin),type);
  const compact=small.locator('[data-editorial-artwork='+kind+']');await compact.waitFor();
  assert.equal(await compact.evaluate(el=>getComputedStyle(el).animationName),'none');
  const bounds=await compact.boundingBox();
  assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=320&&bounds.y+bounds.height<=240,JSON.stringify(bounds));
  if(process.env.EDITORIAL_CAPTURE==='1')await small.screenshot({path:'/tmp/overlay-editorial-small-'+kind+'.png'});
 }
 assert.deepEqual(errors,[]);
 console.log('Studio selection, three authored cards, URL-backed compact source, real CSS, counts, in-place switch, fallback and reduced motion passed.');
}finally{await browser?.close();await server.close();}
