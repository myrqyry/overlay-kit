// Actual editor and source path: inspect metadata, live toggle and animated row ownership.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-chat-metadata-smoke',server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 const page=await context.newPage(),source=await context.newPage();
 const errors=[];for(const p of [page,source])p.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];
 await source.goto(base+'chat.html?live=0&replies=1&messageTraits=1&cheerBits=1&ttl=120');
 await page.goto(base+'?letterEnter=typewriter&letterEnterMs=1200&ttl=120&enter=none&nameplate=floating');
 await page.locator('#inspector-test').click();
 await page.locator('#edit-wall').click();assert.ok(await page.locator('#send-metadata').isHidden());
 await page.locator('#edit-chat').click();
 await page.locator('#chat-preview[data-preview-ready=true]').waitFor();
 const frame=page.frameLocator('#chat-preview');
 await page.locator('#send-metadata').click();
 const row=frame.locator('[data-message-id^=metadata-]').first();await row.waitFor();
 assert.equal(await row.locator('.overlay-chat-metadata').count(),0);
 await row.evaluate(el=>window.richProbe={row:el,body:el.querySelector('.overlay-message-content'),art:el.querySelector('.overlay-emote'),caret:el.querySelector('.overlay-typewriter-caret'),glyph:el.querySelector('.overlay-letter')});
 for(const [search,key,selector] of [
  ['Reply context','showReplies','.overlay-reply-context'],
  ['Message traits','showMessageTraits','[data-trait=first]'],
  ['Cheermote bit counts','showCheerBits','.overlay-cheer-bits']
 ]){
 await page.locator('#inspector-design').click();
  await page.locator('#search-options').fill(search);
  await page.locator('#opt-'+key).check();
  await row.locator(selector).waitFor();
 }
 const actual=await row.evaluate(el=>{
  const p=window.richProbe,reply=el.querySelector('.overlay-reply-context'),content=el.querySelector('.overlay-message-content'),bits=el.querySelector('.overlay-cheer-bits');
  return {sameRow:p.row===el,sameBody:p.body===content,sameArt:p.art===el.querySelector('.overlay-emote'),
   sameGlyph:p.glyph===el.querySelector('.overlay-letter'),
   caretPreservedOrFinished:!p.caret||p.caret===el.querySelector('.overlay-typewriter-caret')||(!el.querySelector('.overlay-typewriter-caret')&&[...el.querySelectorAll('.overlay-typewriter-step')].every(step=>step.style.display!=='none')),
   action:getComputedStyle(content).fontStyle,reply:reply.textContent,replyWidth:reply.getBoundingClientRect().width,
   bits:bits.textContent,traits:[...el.querySelectorAll('[data-trait]')].map(e=>e.textContent),bitsAnimated:!!bits.querySelector('.overlay-letter')};
 });
 assert.ok(actual.sameRow&&actual.sameBody&&actual.sameArt&&actual.sameGlyph&&actual.caretPreservedOrFinished);
 assert.equal(actual.action,'italic');assert.equal(actual.bits,'100');assert.ok(actual.replyWidth>0);
 assert.deepEqual(actual.traits,['First chat','Highlighted','Reward']);assert.equal(actual.bitsAnimated,false);
 assert.equal(await source.locator('[data-message-id^=metadata-]').count(),0);
 const href=await page.locator('#chat-url').evaluate(el=>el.href);
 for(const key of ['replies','messageTraits','cheerBits'])assert.equal(new URL(href).searchParams.get(key),'1');
 // Ordinary source uses the identical renderer but not editor-only test traffic.
 await page.evaluate(()=>{
  const channel=new BroadcastChannel('myrqyry-overlay-kit-v1');
  channel.postMessage({type:'message',message:{id:'metadata-live-path',timestamp:Date.now(),user:{name:'Real fixture',badges:[]},reply:{parentUsername:'moss',parentMessageBody:'<img src=x onerror=alert(1)>'},traits:{firstMessage:true},parts:[{type:'text',text:'safe'}]}});
  channel.close();
 });
 const sourceRow=source.locator('[data-message-id=metadata-live-path]');
 await sourceRow.locator('.overlay-reply-context').waitFor();
 assert.equal(await sourceRow.locator('.overlay-reply-context img').count(),0);
 assert.ok((await sourceRow.locator('.overlay-reply-context').textContent()).includes('<img'));
 await page.locator('#opt-showCheerBits').uncheck();await row.locator('.overlay-cheer-bits').waitFor({state:'detached'});
 assert.ok(await row.evaluate(el=>window.richProbe.body===el.querySelector('.overlay-message-content')));
 assert.deepEqual(errors,[]);
 console.log({...actual,sourceIsolation:true,ordinarySourceMetadata:true,bitToggleRestored:true});
}finally{await browser?.close();await server.close();}
