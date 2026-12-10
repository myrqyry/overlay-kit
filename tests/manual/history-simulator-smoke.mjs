// Browser integration: committed edit history and isolated preview-only traffic.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-history-simulator-smoke',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 const source=await context.newPage(),page=await context.newPage();
 const errors=[];for(const p of [page,source])p.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];
 await source.goto(base+'chat.html?live=0&ttl=120');
 await page.goto(base+'?font=20&ttl=120&enter=none');
 await page.locator('#edit-chat').click();
 await page.locator('#chat-preview[data-preview-ready=true]').waitFor();
 await page.locator('#search-options').fill('font');
 const font=page.locator('#opt-font');await font.waitFor();
 const fontUrl=async()=>new URL(await page.locator('#chat-url').evaluate(e=>e.href)).searchParams.get('font');
 const undo=page.locator('#undo-edit'),redo=page.locator('#redo-edit');
 assert.ok(await undo.isDisabled());
 await font.evaluate(el=>{for(const n of [24,28,34]){el.value=String(n);el.dispatchEvent(new Event('input',{bubbles:true}));}});
 assert.ok(await undo.isDisabled());
 await font.evaluate(el=>el.dispatchEvent(new Event('change',{bubbles:true})));
 assert.equal(await fontUrl(),'34');await undo.click();
 assert.equal(await font.inputValue(),'20');assert.ok(await undo.isDisabled());
 await redo.click();assert.equal(await fontUrl(),'34');
 await page.locator('#edit-wall').click();assert.ok(await undo.isDisabled());
 await page.locator('#edit-chat').click();await undo.click();
 await font.evaluate(el=>{el.value='29';el.dispatchEvent(new Event('change',{bubbles:true}));});
 assert.ok(await redo.isDisabled());assert.equal(await fontUrl(),'29');
 await page.locator('#preview-canvas-tools').click({position:{x:3,y:3}});
 await page.keyboard.press('Control+z');assert.equal(await font.inputValue(),'20');
 await page.keyboard.press('Control+Shift+z');assert.equal(await fontUrl(),'29');
 // Exercise native repeated keyboard changes; use a controlled monotonic
 // clock for edit grouping so CI scheduling cannot split the gesture.
 await page.evaluate(()=>{window.historyTime=10000;Object.defineProperty(performance,'now',{configurable:true,value:()=>window.historyTime});});
 await font.focus();
 for(let i=0;i<5;i++){
  await page.evaluate(()=>window.historyTime+=40);
  await page.keyboard.press('ArrowRight');
 }
 assert.equal(await fontUrl(),'34');
 assert.equal(await undo.getAttribute('aria-label'),'Undo: Message text size');
 assert.equal(await page.locator('#history-action').textContent(),'Last edit: Message text size');
 await undo.click();assert.equal(await fontUrl(),'29');
 assert.equal(await redo.getAttribute('aria-label'),'Redo: Message text size');
 await redo.click();assert.equal(await fontUrl(),'34');
 // Same slider after navigation is independent; a pause also seals a group.
 await font.focus();await page.keyboard.press('ArrowRight');assert.equal(await fontUrl(),'35');
 await page.evaluate(()=>window.historyTime+=401);
 await page.keyboard.press('ArrowRight');assert.equal(await fontUrl(),'36');
 await undo.click();assert.equal(await fontUrl(),'35');
 await undo.click();assert.equal(await fontUrl(),'34');
 await undo.click();assert.equal(await fontUrl(),'29');
 await page.evaluate(()=>delete performance.now);

 // Monitor packets in the real preview, and verify a same-origin ordinary source stays empty.
 const frame=page.frameLocator('#chat-preview');
 await frame.locator('body').evaluate(()=>{window.simIds=[];window.addEventListener('message',e=>{if(e.data?.type==='overlay-kit-simulated-chat')window.simIds.push(e.data.message.id);});});
 await page.locator('#inspector-test').click();
 await page.locator('.preview-simulator summary').click();
 await page.locator('#sim-rate').selectOption('5');
 await page.locator('#sim-duration').selectOption('5');
 await page.locator('#sim-toggle').click();
 await frame.locator('[data-message-id^="sim-"]').first().waitFor();
 await page.locator('#sim-toggle').click();
 const count=await frame.locator('body').evaluate(()=>window.simIds.length);
 await page.waitForTimeout(700);
 assert.equal(await frame.locator('body').evaluate(()=>window.simIds.length),count);
 assert.equal(await source.locator('[data-message-id^="sim-"]').count(),0);
 assert.ok(count>0);
 assert.deepEqual(errors,[]);
 console.log({undoRedo:true,oneDragOneStep:true,groupedNativeKeyboard:true,namedActions:true,independentHistory:true,keyboard:true,previewPackets:count,sourcePackets:0,stopped:true});
}finally{await browser?.close();await server.close();}
