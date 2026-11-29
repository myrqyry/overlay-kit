// Built worker and real browser networking to a controlled cross-origin HTTP
// fixture. Never contacts Google or uses an actual API key.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(import.meta.dirname,'../../../neural-field-notes/node_modules/playwright/index.mjs')).href);
const root=resolve(import.meta.dirname,'../../dist-pages'),prefix='/overlay-kit/';
const video='jfKfPfyJRdk',key='AIza'+'FixtureKeyForTestingOnly012345678901',replacement='AIza'+'ReplacementFixtureKeyOnly01234567890';
const storage='myrqyry-overlay-kit-youtube-restricted-key-v1';
let appOrigin,workerPath,workerLoads=0,blockWorker=false,lookups=0,polls=0;
const requests=[],errors=[];
const api=createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 res.setHeader('Access-Control-Allow-Origin',appOrigin);
 res.setHeader('Access-Control-Allow-Headers','x-goog-api-key');
 res.setHeader('Access-Control-Allow-Methods','GET, OPTIONS');
 res.setHeader('Content-Type','application/json');
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 const supplied=req.headers['x-goog-api-key'];
 const correct=supplied===key||supplied===replacement;
 requests.push({correct,replaced:supplied===replacement,path:url.pathname,hasKey:url.searchParams.has('key'),cursor:url.searchParams.get('pageToken'),referer:req.headers.referer,origin:req.headers.origin});
 if(!correct){res.writeHead(403);res.end('{}');return;}
 if(url.pathname.endsWith('/videos')){
  lookups++;res.end(JSON.stringify({items:[{snippet:{channelId:'fixture-channel',channelTitle:'Fixture'},liveStreamingDetails:{activeLiveChatId:'fixture-chat'}}]}));return;
 }
 if(!url.pathname.endsWith('/liveChat/messages')){res.writeHead(404);res.end('{}');return;}
 polls++;
 const stamp=new Date().toISOString();
 const activePollItem={id:'fixture-poll',snippet:{type:'pollEvent',publishedAt:stamp,pollDetails:{metadata:{status:'active',questionText:'Choose a path',options:[{optionText:'Left'},{optionText:'Right'}]}}}};
 res.end(JSON.stringify({nextPageToken:'next-'+polls,pollingIntervalMillis:100,activePollItem,items:[{id:'fixture-message-'+polls,snippet:{type:'textMessageEvent',publishedAt:stamp,displayMessage:'Test message'},authorDetails:{channelId:'viewer',displayName:'Fixture viewer'}}]}));
});
await new Promise(r=>api.listen(0,'127.0.0.1',r));
const apiOrigin='http://127.0.0.1:'+api.address().port;
const rewrite=destination=>`const nativeFetch=globalThis.fetch.bind(globalThis);globalThis.fetch=(input,init)=>{const url=String(input);return url.startsWith('https://www.googleapis.com/youtube/v3/')?nativeFetch(url.replace('https://www.googleapis.com',${JSON.stringify(destination)}),init):nativeFetch(input,init);};\n`;
const app=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(!path.startsWith(prefix))throw Error('not found');
  const file=resolve(root,path.slice(prefix.length)||'index.html');
  if(!file.startsWith(root+'/'))throw Error('not found');
  let body=await readFile(file);
  if(file.includes('shared-browser-worker')){
   workerLoads++;workerPath=path;
   if(blockWorker)throw Error('blocked worker');
   body=Buffer.concat([Buffer.from(rewrite(apiOrigin)),body]);
  }
  const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain'}[extname(file)];
  res.writeHead(200,{'Content-Type':mime??'application/octet-stream'});res.end(body);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>app.listen(0,'127.0.0.1',r));
appOrigin='http://127.0.0.1:'+app.address().port;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext();
 // Allow the direct fallback to use the same test endpoint.
 await ctx.addInitScript(rewrite(apiOrigin));
 const open=async(path)=>{const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(appOrigin+prefix+path);return p;};
 const setup=await open('youtube-setup.html');
 await setup.locator('input[type=password]').fill(key);
 await setup.locator('button[type=submit]').click();
 await setup.getByRole('checkbox',{name:/Share YouTube polling/}).check();
 await setup.reload();
 assert.equal(await setup.getByRole('checkbox',{name:/Share YouTube polling/}).isChecked(),true);
 const query='?source=youtube:'+video;
 const a=await open('events.html'+query+'&poll=1');
 const poll=p=>p.locator('.overlay-engagement-card[data-kind=poll]').getByText('Choose a path',{exact:true});
 await poll(a).waitFor({timeout:10000});
 const b=await open('events.html'+query+'&poll=1');
 await poll(b).waitFor({timeout:5000});
 assert.equal(lookups,1);assert.equal(polls,1);assert.equal(workerLoads,1);
 const chat=await open('chat.html'+query);
 await chat.locator('.overlay-chat-message[data-message-id^="youtube:'+video+':"]').first().waitFor({timeout:18000});
 assert.equal(lookups,1);assert.equal(polls,2);
 assert.equal(requests.filter(r=>r.path.endsWith('/liveChat/messages'))[1].cursor,'next-1');
 assert.ok(requests.every(r=>r.correct&&!r.hasKey&&r.origin===appOrigin&&r.referer===appOrigin+'/'));
 await a.close();await b.close();
 await setup.locator('input[type=password]').fill(replacement);
 await setup.locator('button[type=submit]').click();
 const c=await open('events.html'+query+'&poll=1');
 await poll(c).waitFor({timeout:10000});
 assert.equal(lookups,2);assert.equal(polls,3);
 assert.equal(requests.filter(r=>r.replaced&&r.path.endsWith('/liveChat/messages')).length,1);
 const old=requests.filter(r=>!r.replaced).length;
 // An extra port without a storage watcher simulates an abandoned subscriber.
 // The setup page must revoke it as well, not merely close ordinary pages.
 await setup.evaluate(async({workerPath,video,key})=>{
  const worker=new SharedWorker(workerPath,{type:'module',name:'overlay-kit-public-chat-v1'});
  window.fixturePort=worker.port;
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('worker handshake timeout')),5000);
   worker.port.onmessage=({data})=>{
    if(data.type==='ready'){clearTimeout(timer);resolve();}
    if(data.type==='revoked')window.fixtureRevoked=true;
   };
   worker.port.start();worker.port.postMessage({type:'subscribe',source:{platform:'youtube',channel:video},youtubeApiKey:key});
  });
 },{workerPath,video,key:replacement});
 await chat.close();await c.close();
 await setup.getByRole('button',{name:'Forget key'}).click();
 await setup.waitForFunction(()=>window.fixtureRevoked===true);
 const before=requests.length;
 await setup.waitForTimeout(11000);
 assert.equal(requests.length,before);assert.equal(requests.filter(r=>!r.replaced).length,old);
 assert.equal(await setup.evaluate(k=>localStorage.getItem(k),storage),null);
 // A fresh profile with a deliberately unavailable worker must use its
 // ordinary browser reader, still with the same header-only credentials.
 blockWorker=true;
 const isolated=await browser.newContext();await isolated.addInitScript(rewrite(apiOrigin));
 const fallbackSetup=await isolated.newPage();await fallbackSetup.goto(appOrigin+prefix+'youtube-setup.html');
 await fallbackSetup.locator('input[type=password]').fill(key);await fallbackSetup.locator('button[type=submit]').click();
 await fallbackSetup.getByRole('checkbox',{name:/Share YouTube polling/}).check();
 const fallback=await isolated.newPage();fallback.on('pageerror',e=>errors.push(e.message));await fallback.goto(appOrigin+prefix+'events.html'+query+'&poll=1');
 await poll(fallback).waitFor({timeout:18000});assert.equal(lookups,3);assert.equal(polls,4);
 assert.ok(requests.every(r=>r.correct&&!r.hasKey&&r.origin===appOrigin&&r.referer===appOrigin+'/'));
 await isolated.close();
 assert.deepEqual(errors,[]);
 console.log('PASS: account sharing preference without URL flags; shared YouTube: one lookup, one poll cursor for three documents, late poll hydration, origin/referrer and header-only key, key replacement, orphan revocation, forget stops polling, blocked-worker fallback');
}finally{await browser?.close();app.close();api.close();}
