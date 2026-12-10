// Actual Studio history deck, scoped parent control and ordinary source isolation.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-event-history',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),errors=[];
 const page=await context.newPage(),source=await context.newPage();
 for(const p of [page,source])p.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];await source.goto(base+'events.html?live=0');
 await page.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:false,avatars:false,events:true})));
 await page.goto(base+'?eventDuration=2&eventMotion=none&eventExit=none');await page.locator('#edit-events').click();
 await page.locator('#events-preview[data-preview-ready=true]').waitFor();
 await page.evaluate(()=>{const f=document.querySelector('#events-preview'),u=new URL(f.src);u.searchParams.set('live','0');f.dataset.previewReady='false';f.src=u.href;});
 await page.locator('#events-preview[data-preview-ready=true]').waitFor();
 await page.locator('#inspector-test').click();
 await page.locator('#event-history-deck summary').click();
 const frame=page.frameLocator('#events-preview'),card=frame.locator('.overlay-event-alert'),select=page.locator('#event-history-select'),replay=page.locator('#event-history-replay'),status=page.locator('#event-playback-status');
 await page.evaluate(()=>{
  window.sendHistory=(type,id,replace=false)=>document.querySelector('#events-preview').contentWindow.postMessage({type:'overlay-kit-event-preview',replace,signal:{schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'test'},event:{type,id,occurredAtMs:Date.now(),receivedAtMs:Date.now()},actor:{platform:'twitch',username:id,displayName:id},measurements:{count:42,bits:100}}},location.origin);
  window.sendHistory('follow','First',true);window.sendHistory('raid','Second');window.sendHistory('cheer','Third');
 });
 await card.getByText('First followed the channel!',{exact:true}).waitFor();
 await page.waitForFunction(()=>document.querySelector('#event-history-select').options.length===1);
 assert.ok(await replay.isDisabled());
 await page.locator('#event-history-count').getByText('(3/25)',{exact:true}).waitFor();
 await status.getByText('Idle · 0 waiting',{exact:true}).waitFor();
 const entries=await select.locator('option').evaluateAll(opts=>opts.map(o=>({id:o.value,text:o.textContent})));
 assert.equal(entries.length,3);assert.match(entries[0].text,/Third/);assert.match(entries[2].text,/First/);
 await select.selectOption(entries[2].id);await replay.click();
 await card.getByText('First followed the channel!',{exact:true}).waitFor();
 assert.ok(await replay.isDisabled());assert.equal(await select.locator('option').count(),3);
 await status.getByText('Idle · 0 waiting',{exact:true}).waitFor();
 await select.selectOption(entries[1].id);await replay.click();
 await card.getByText('Second raided with 42 viewers!',{exact:true}).waitFor();
 assert.equal(await select.locator('option').count(),3);
 await status.getByText('Idle · 0 waiting',{exact:true}).waitFor();
 await page.evaluate(()=>window.sendHistory('follow','New scope',true));
 await page.waitForFunction(()=>document.querySelector('#event-history-select').options.length===1);
 assert.notEqual(await select.inputValue(),entries[2].id);
 assert.equal(await source.locator('.overlay-event-alert').count(),0);
 assert.deepEqual(errors,[]);
 console.log({historyEntries:entries.length,newestFirst:true,activeGuard:true,replayedOldestAndMiddle:true,replayDoesNotDuplicate:true,clearInvalidatesOldIds:true,ordinarySourceUnaffected:true,noPageErrors:true});
}finally{await browser?.close();await server.close();}
