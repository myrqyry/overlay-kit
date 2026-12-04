// Real Studio and source; deterministic local font binary fixture, no CDN required.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-legible-typography',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),errors=[],requests=[];
 const base=server.resolvedUrls.local[0];
 const font=readFileSync(process.env.FONT_FIXTURE??'/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf');
 await context.route('**/api/fonts/css?*',async route=>{
   const u=new URL(route.request().url()),family=u.searchParams.get('family'),weight=u.searchParams.get('weight')??'400';
   requests.push({family,weight});assert.ok(['Atkinson Hyperlegible','Lexend','IBM Plex Sans'].includes(family));
   await route.fulfill({contentType:'text/css',body:'@font-face{font-family:'+JSON.stringify(family)+';font-weight:'+weight+';src:url("/fixture-legible.ttf") format("truetype");font-display:swap}'});
 });
 await context.route('**/fixture-legible.ttf',route=>route.fulfill({contentType:'font/ttf',body:font}));
 const studio=await context.newPage(),ordinary=await context.newPage();
 for(const p of [studio,ordinary])p.on('pageerror',e=>errors.push(e.message));
 await ordinary.goto(base+'chat.html?live=0');
 await studio.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:true,avatars:false,events:false})));
 await studio.goto(base+'?ttl=120&enter=none');
 await studio.locator('#edit-chat').click();await studio.locator('#chat-preview[data-preview-ready=true]').waitFor();
 await studio.locator('#search-options').fill('Google Font');
 const picks=studio.locator('[data-legible-font]');assert.equal(await picks.count(),3);
 assert.equal(requests.length,0);
 await studio.locator('[data-legible-font="Lexend"]').click();
 await studio.evaluate(()=>{
  const f=document.querySelector('#chat-preview');f.contentWindow.postMessage({type:'overlay-kit-simulated-chat',message:{id:'legible',sourceId:'preview:simulator',timestamp:Date.now(),platform:'twitch',user:{name:'Fox',badges:[]},parts:[{type:'text',text:'Il1 O0 — clear text'}]}},location.origin);
 });
 const row=studio.frameLocator('#chat-preview').locator('[data-message-id="legible"]');
 await row.waitFor();await row.evaluate(el=>window.legibleContent=el.querySelector('.overlay-message-content'));
 await studio.locator('#search-options').fill('Font weight');
 await studio.locator('#opt-fontWeight').evaluate(el=>{el.value='600';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await studio.locator('#search-options').fill('Letter spacing');
 await studio.locator('#opt-letterSpacing').evaluate(el=>{el.value='1.2';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await studio.waitForFunction(()=>{const d=document.querySelector('#chat-preview').contentDocument,r=d.querySelector('[data-message-id="legible"]');return r?.style.fontWeight==='600'&&r.style.letterSpacing==='1.2px';});
 assert.ok(await row.evaluate(el=>el.querySelector('.overlay-message-content')===window.legibleContent));
 const actual=await row.evaluate(async el=>{await document.fonts.load('600 20px Lexend');await document.fonts.ready;return {family:getComputedStyle(el).fontFamily,weight:getComputedStyle(el).fontWeight,spacing:getComputedStyle(el).letterSpacing,loaded:[...document.fonts].some(f=>f.family==='Lexend'&&f.weight==='600'&&f.status==='loaded'),sheets:document.querySelectorAll('link[data-google-font-sheet]').length};});
 assert.match(actual.family,/Lexend/);assert.equal(actual.weight,'600');assert.equal(actual.spacing,'1.2px');assert.equal(actual.loaded,true);assert.equal(actual.sheets,1);
 assert.ok(requests.some(r=>r.family==='Lexend'&&r.weight==='600'));assert.ok(requests.every(r=>r.family==='Lexend'));
 const url=new URL(await studio.locator('#chat-url').evaluate(e=>e.href));
 assert.equal(url.searchParams.get('gfont'),'Lexend');assert.equal(url.searchParams.get('fontWeight'),'600');assert.equal(url.searchParams.get('letterSpacing'),'1.2');
 assert.equal(await ordinary.locator('link[data-google-font-sheet]').count(),0);
 await studio.locator('#search-options').fill('Google Font');await studio.getByRole('button',{name:'Use system font instead of Google Fonts'}).click();
 await studio.waitForFunction(()=>!document.querySelector('#chat-preview').contentDocument.querySelector('link[data-google-font-sheet]'));
 assert.deepEqual(errors,[]);
 console.log({actual,selectedOnly:true,retainedContent:true,urlRoundTrip:true,sourceIsolation:true,clearRemovesSheet:true});
}finally{await browser?.close();await server.close();}
