import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-chat-danmaku',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 const studio=await context.newPage(),source=await context.newPage(),errors=[];
 for(const page of [studio,source])page.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];
 await source.setViewportSize({width:320,height:240});
 await source.goto(base+'chat.html?live=0&layout=danmaku&danmakuSpeed=4&ttl=120&padding=6&font=18&max=40&enter=pop');
 await studio.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:true,avatars:false,events:false})));
 await studio.goto(base+'?ttl=120&padding=8&max=40&enter=pop&messageBg=name-paint&messageOutline=2');
 await studio.locator('#edit-chat').click();
 await studio.locator('#chat-preview[data-preview-ready=true]').waitFor();
 await studio.locator('#search-options').fill('Chat layout');
 await studio.locator('#opt-chatLayout').selectOption('danmaku');
 await studio.locator('#search-options').fill('Danmaku speed');
 await studio.locator('#opt-danmakuSpeed').evaluate(el=>{el.value='4';el.dispatchEvent(new Event('change',{bubbles:true}));});
 const frame=studio.frameLocator('#chat-preview');
 await frame.locator('#overlay-root[data-chat-layout=danmaku]').waitFor();
 const url=new URL(await studio.locator('#chat-url').evaluate(el=>el.href));
 assert.equal(url.searchParams.get('layout'),'danmaku');assert.equal(url.searchParams.get('danmakuSpeed'),'4');
 const messages=Array.from({length:18},(_,i)=>({id:'flight'+i,timestamp:Date.now(),platform:'twitch',sourceId:'preview:simulator',user:{name:'Fox '+i,color:'#ee6622',badges:[]},parts:[{type:'text',text:i%3===0?'longer message with wrapping text '+i:'hello '+i}]}));
 await studio.evaluate(messages=>{const f=document.querySelector('#chat-preview');for(const message of messages)f.contentWindow.postMessage({type:'overlay-kit-simulated-chat',message},location.origin);},messages);
 await frame.locator('[data-message-id=flight0][data-danmaku-state=flying]').waitFor({state:'attached'});
 const measure=()=>frame.locator('#overlay-root').evaluate(root=>{
   const b=root.getBoundingClientRect();
   const all=[...root.querySelectorAll('[data-message-id^=flight]')];
   const visible=all.filter(e=>e.dataset.danmakuState==='flying').map(e=>({id:e.dataset.messageId,...e.getBoundingClientRect().toJSON()})).filter(r=>r.right>b.left&&r.left<b.right);
   return {bounds:b.toJSON(),visible,queued:all.filter(e=>e.dataset.danmakuState==='waiting').length,total:all.length};
 });
 let seen=false,queued=false;
 for(let i=0;i<10;i++){
   await studio.waitForTimeout(160);
   const m=await measure();queued||=m.queued>0;seen||=m.visible.length>0;
   for(const [j,a] of m.visible.entries()){
     assert.ok(a.top>=m.bounds.top-1&&a.bottom<=m.bounds.bottom+1,'lane outside source');
     for(const b of m.visible.slice(j+1))assert.ok(a.right<=b.left+.5||b.right<=a.left+.5||a.bottom<=b.top+.5||b.bottom<=a.top+.5,'overlap '+a.id+' '+b.id);
   }
 }
 assert.ok(seen&&queued);assert.equal(await source.locator('[data-message-id]').count(),0);
 await frame.locator('[data-message-id=flight0]').waitFor({state:'detached',timeout:10000});
 await studio.locator('#search-options').fill('Chat layout');
 await studio.locator('#opt-chatLayout').selectOption('stack');
 await frame.locator('#overlay-root[data-chat-layout=stack]').waitFor();
 assert.equal(await frame.locator('[data-danmaku-state]').count(),0);
 // Real standalone source receives a separate batch through the supported
 // broadcast channel, at compact dimensions and with reduced motion enabled.
 await source.emulateMedia({reducedMotion:'reduce'});
 await source.evaluate(messages=>{const channel=new BroadcastChannel('myrqyry-overlay-kit-v1');for(const message of messages)channel.postMessage({type:'message',message:{...message,id:'compact-'+message.id}});channel.close();},messages);
 await source.locator('[data-message-id=compact-flight0][data-danmaku-state=flying]').waitFor({state:'attached'});
 const row=source.locator('[data-message-id=compact-flight0]');
 const before=await row.boundingBox();await source.waitForTimeout(300);const after=await row.boundingBox();
 assert.ok(before&&after&&Math.abs(before.x-after.x)<.5&&before.width<=320&&before.y>=0&&before.y+before.height<=240);
 assert.deepEqual(errors,[]);
 console.log('DANMAKU_BROWSER_PASS',{seen,queued,sourceIsolation:true,liveLayoutSwitch:true,compactReducedMotion:true,url:url.searchParams.toString()});
}finally{await browser?.close();await server.close();}
