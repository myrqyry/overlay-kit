import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(import.meta.dirname,'../../../neural-field-notes/node_modules/playwright/index.mjs')).href);
const template=await readFile(resolve('dist-pages/portable-overlay.html'),'utf8');
const platform=process.env.OVERLAY_SMOKE_PLATFORM??'twitch',channel=process.env.OVERLAY_SMOKE_CHANNEL??'xqc';
assert.ok(['twitch','kick'].includes(platform));assert.match(channel,/^[a-z0-9_-]{1,40}$/);
const dir=await mkdtemp(resolve(tmpdir(),'overlay-file-'));
let browser;
try{
 const file=resolve(dir,'overlay.html');
 const q=new URLSearchParams({source:platform+':'+channel,font:'32',ttl:'60'}).toString().replaceAll('&','&amp;');
 await writeFile(file,template.replace('data-view="__OVERLAY_VIEW__" data-portable-query="__OVERLAY_QUERY__"','data-view="chat" data-portable-query="'+q+'"'));
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext(),page=await context.newPage(),errors=[],localRequests=[],sockets=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().startsWith('file:')||/https?:\/\/(localhost|127\.0\.0\.1)/.test(r.url()))localRequests.push(r.url());});
 page.on('websocket',w=>sockets.push(w.url()));page.on('console',m=>{if(m.type()==='error')console.log('browser:',m.text().slice(0,240));});
 await page.goto(pathToFileURL(file).href);
 await page.locator('.overlay-chat-message[data-message-id^="'+platform+':'+channel+':"]').first().waitFor({timeout:40000});
 assert.deepEqual(errors,[]);assert.deepEqual(localRequests,[pathToFileURL(file).href]);
 assert.ok(sockets.some(s=>s.includes(platform==='twitch'?'irc-ws.chat.twitch.tv':'.pusher.com')));
 console.log('PASS: actual file:// source, direct '+platform+' live messages, no local server or extra file requests');
}finally{await browser?.close();await rm(dir,{recursive:true,force:true});}
