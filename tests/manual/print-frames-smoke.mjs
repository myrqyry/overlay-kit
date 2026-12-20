import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-print-frames',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const base=server.resolvedUrls.local[0],errors=[];
 const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:true,avatars:false,events:false})));
 await page.goto(base+'?background=100&ttl=120&enter=none');
 await page.locator('#edit-chat').click();
 await page.locator('#chat-preview[data-preview-ready=true]').waitFor();
 await page.evaluate(()=>{const f=document.querySelector('#chat-preview');const u=new URL(f.src);u.searchParams.set('live','0');f.dataset.previewReady='false';f.src=u.href;});
 await page.locator('#chat-preview[data-preview-ready=true]').waitFor();
 const frame=page.frameLocator('#chat-preview');
 await page.locator('#inspector-test').click();await page.locator('#send-sample').click();
 const row=frame.locator('.overlay-chat-message').first();await row.waitFor();
 await row.evaluate(el=>window.printProbe={row:el,body:el.querySelector('.overlay-message-content'),name:el.querySelector('[data-username]'),nameStyle:el.querySelector('[data-username]')?.getAttribute('style')});
 await page.locator('#inspector-design').click();await page.locator('#search-options').fill('Theme frame');
 const frames=['risograph','linocut','cyanotype','xerox','collage'];
 const actual=new Set();
 for(const id of frames){
  await page.locator('#opt-chatFrame').selectOption(id);
  await frame.locator('[data-broadcast-frame='+id+']').first().waitFor({state:'attached'});
  const css=await row.evaluate(el=>({bg:getComputedStyle(el).backgroundImage,shadow:getComputedStyle(el).boxShadow,same:el===window.printProbe.row&&el.querySelector('.overlay-message-content')===window.printProbe.body&&el.querySelector('[data-username]')===window.printProbe.name&&el.querySelector('[data-username]')?.getAttribute('style')===window.printProbe.nameStyle}));
  assert.ok(css.same);assert.notEqual(css.bg,'none');assert.notEqual(css.shadow,'none');actual.add(css.bg);
  assert.equal(new URL(await page.locator('#chat-url').getAttribute('href'),base).searchParams.get('chatFrame'),id);
 }
 assert.equal(actual.size,5);
 const small=await context.newPage();small.on('pageerror',e=>errors.push(e.message));
 await small.setViewportSize({width:320,height:240});
 const card=small.locator('.overlay-chat-message').first();
 const chatSample=async()=>small.evaluate(async()=>{
  const {sampleMessage}=await import('/demo/sample.ts');
  window.postMessage({type:'overlay-kit-simulated-chat',message:{...sampleMessage(0),id:'print-compact-sample',sourceId:'preview:simulator'}},location.origin);
 });
 const eventSample=async()=>small.evaluate(async()=>{
  const {sampleSocialSignal}=await import('/demo/sample-events.ts');
  window.postMessage({type:'overlay-kit-event-preview',signal:sampleSocialSignal(1,'raid'),replace:true},location.origin);
 });
 for(const id of frames){
  await small.goto(base+'chat.html?preview=1&live=0&chatFrame='+id+'&background=100&enter=none&ttl=60');
  await chatSample();await card.waitFor({state:'attached'});
  const css=await card.evaluate(el=>({bg:getComputedStyle(el).backgroundImage,color:getComputedStyle(el).color,bounds:el.getBoundingClientRect().toJSON()}));
  assert.notEqual(css.bg,'none');assert.ok(css.bounds.width<=320);
  if(process.env.PRINT_CAPTURE==='1')await small.screenshot({path:'/tmp/overlay-print-'+id+'.png'});
  await small.goto(base+'chat.html?preview=1&live=0&chatFrame='+id+'&background=0&enter=none&ttl=60');
  await chatSample();await card.waitFor({state:'attached'});
  const clear=await card.evaluate(el=>{
   const s=getComputedStyle(el);const canvas=document.createElement('canvas');canvas.width=1;canvas.height=1;const c=canvas.getContext('2d');
   const alpha=value=>{c.clearRect(0,0,1,1);c.fillStyle=value;c.fillRect(0,0,1,1);return c.getImageData(0,0,1,1).data[3]};
   const colors=(s.backgroundImage+' '+s.boxShadow+' '+s.outlineColor).match(/(?:rgba?|color)\([^)]*\)/g)??[];
   return {colors,alpha:colors.map(alpha),background:s.backgroundColor};
  });
  assert.ok(clear.colors.length>2&&clear.alpha.every(n=>n===0),id+JSON.stringify(clear));
  await small.goto(base+'events.html?preview=1&live=0&eventFrame='+id+'&eventStyle=soft&eventDuration=30');
  const alert=small.locator('.overlay-event-alert');await eventSample();await alert.waitFor();
  const eventBackground=await alert.evaluate(el=>getComputedStyle(el).backgroundImage);
  assert.notEqual(eventBackground,'none');
  assert.ok(eventBackground.split('gradient(').length>2,id+eventBackground);
 }
 await small.goto(base+'chat.html?preview=1&live=0&chatFrame=risograph&chatCrispKey=1&background=100&enter=none&ttl=60');
 await chatSample();await card.waitFor({state:'attached'});assert.equal(await card.evaluate(el=>getComputedStyle(el).backgroundImage),'none');
 await small.goto(base+'chat.html?preview=1&live=0&chatFrame=risograph&messageBg=user-color&background=100&enter=none&ttl=60');
 await chatSample();await card.waitFor({state:'attached'});assert.equal(await card.evaluate(el=>getComputedStyle(el).backgroundImage),'none');
 await small.goto(base+'chat.html?preview=1&live=0&chatFrame=risograph&messageBg=name-paint&background=100&enter=none&ttl=60');
 await chatSample();await card.waitFor({state:'attached'});
 assert.equal(await card.getAttribute('data-message-background'),'name-paint');
 assert.ok(!(await card.evaluate(el=>getComputedStyle(el).backgroundImage)).includes('circle at 2px 2px'));
 await small.goto(base+'events.html?preview=1&live=0&eventFrame=risograph&eventStyle=paper&eventDuration=30');
 await eventSample();await small.locator('.overlay-event-alert').waitFor();assert.equal(await small.locator('.overlay-event-alert').evaluate(el=>getComputedStyle(el).backgroundImage),'none');
 assert.deepEqual(errors,[]);
 console.log('Five distinct print frames, Studio hot switching and URLs, compact Chat and Events, all alpha-zero layers, custom fill, crisp key and event style precedence passed.');
}finally{await browser?.close();await server.close();}
