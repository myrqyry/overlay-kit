import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(import.meta.dirname,'../../../neural-field-notes/node_modules/playwright/index.mjs')).href);
const root=resolve(import.meta.dirname,'../../dist-pages'),prefix='/overlay-kit/';
const platform=process.env.OVERLAY_SMOKE_PLATFORM??'twitch',channel=process.env.OVERLAY_SMOKE_CHANNEL??'xqc';
assert.ok(['twitch','kick'].includes(platform));assert.match(channel,/^[a-z0-9_-]{1,40}$/);
const errors=[],workerRequests=[];
let blockWorker=false;
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(!path.startsWith(prefix))throw Error('not found');
  const file=resolve(root,path.slice(prefix.length)||'index.html');
  if(!file.startsWith(root+'/'))throw Error('not found');
  if(file.includes('shared-browser-worker')){
   workerRequests.push(path);
   if(blockWorker)throw Error('blocked worker');
  }
  const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain'}[extname(file)];
  const body=await readFile(file);res.writeHead(200,{'Content-Type':mime??'application/octet-stream'});res.end(body);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext(),cdp=await browser.newBrowserCDPSession();
 const url='http://127.0.0.1:'+server.address().port+prefix+'chat.html?source='+platform+':'+channel;
 const sockets=[];
 const open=async(context)=>{const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('websocket',w=>sockets.push(w.url()));await p.goto(url);return p;};
 const a=await open(ctx),b=await open(ctx);
 const selector='.overlay-chat-message[data-message-id^="'+platform+':'+channel+':"]';
 const ids=p=>p.locator(selector).evaluateAll(rows=>rows.map(r=>r.getAttribute('data-message-id')));
 await Promise.all([a,b].map(p=>p.locator(selector).first().waitFor({timeout:40_000})));
 let shared=false;
 for(let i=0;i<30&&!shared;i++){const aa=await ids(a),bb=await ids(b);shared=aa.some(id=>bb.includes(id));if(!shared)await new Promise(r=>setTimeout(r,250));}
 assert.ok(shared,'both pages must receive the same live message');
 const workers=(await cdp.send('Target.getTargets')).targetInfos.filter(t=>t.type==='shared_worker'&&t.url.includes('shared-browser-worker'));
 assert.equal(workers.length,1);assert.equal(workerRequests.length,1);
 const providerSocket=s=>s.includes(platform==='twitch'?'irc-ws.chat.twitch.tv':'.pusher.com');
 assert.equal(sockets.filter(providerSocket).length,0,'no independent page provider sockets');
 const prior=await ids(b);await a.close();
 await b.waitForFunction(({selector,prior})=>Array.from(document.querySelectorAll(selector)).some(row=>!prior.includes(row.getAttribute('data-message-id'))),{selector,prior},{timeout:35_000});
 await ctx.close();
 // Separate profile and failed worker fetch must return to direct transport.
 blockWorker=true;const fallbackContext=await browser.newContext(),fallback=await open(fallbackContext);
 await fallback.locator(selector).first().waitFor({timeout:40_000});
 assert.ok(sockets.some(providerSocket),'fallback opens a direct provider socket');
 assert.deepEqual(errors,[]);
 console.log('PASS: one built worker at project subpath, common live messages, surviving page, blocked-worker direct fallback');
}finally{await browser?.close();server.close();}
