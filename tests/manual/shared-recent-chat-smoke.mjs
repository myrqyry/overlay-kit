// Built browser source + actual shared worker protocol. Only the upstream
// IRC and HTTP boundaries are synthetic; no real chat content is retained.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(import.meta.dirname,'../../../neural-field-notes/node_modules/playwright/index.mjs')).href);
const root=resolve(import.meta.dirname,'../../dist-pages'),prefix='/overlay-kit/';
let workerLoads=0;
function upstream(){
 const control=new BroadcastChannel('recent-chat-fixture');
 globalThis.fetch=async()=>Response.json({}, {status:404});
 globalThis.WebSocket=class{
  constructor(){
   this.readyState=1;
   this.listener=({data})=>{if(data.type==='line')this.onmessage?.({data:data.line+'\r\n'});};
   control.addEventListener('message',this.listener);
   queueMicrotask(()=>this.onopen?.());
  }
  send(raw){if(raw.includes('JOIN #garden'))queueMicrotask(()=>{
   this.onmessage?.({data:'@emote-only=0 :tmi.twitch.tv ROOMSTATE #garden\r\n'});
   control.postMessage({type:'joined'});
  });}
  close(){if(this.readyState===3)return;this.readyState=3;control.removeEventListener('message',this.listener);this.onclose?.();}
 };
}
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(!path.startsWith(prefix))throw Error('not found');
  const file=resolve(root,path.slice(prefix.length)||'index.html');
  if(!file.startsWith(root+'/'))throw Error('not found');
  let body=await readFile(file);
  if(file.includes('shared-browser-worker')){workerLoads++;body=Buffer.concat([Buffer.from('('+upstream.toString()+')();\n'),body]);}
  const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain'}[extname(file)];
  res.writeHead(200,{'Content-Type':mime??'application/octet-stream'});res.end(body);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext(),errors=[];
 const base='http://127.0.0.1:'+server.address().port+prefix+'chat.html?source=twitch:garden&ttl=60&enter=none&chatTriggers='+encodeURIComponent('!hype -> pulse @any 2s');
 const open=async(opt)=>{const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base+(opt?'&recentChat=1':''));return p;};
 const control=await ctx.newPage();await control.goto('http://127.0.0.1:'+server.address().port+prefix+'chat.html?live=0');
 await control.evaluate(()=>{window.fixtureChannel=new BroadcastChannel('recent-chat-fixture');window.fixtureJoined=0;window.fixtureChannel.onmessage=({data})=>{if(data.type==='joined')window.fixtureJoined++;};});
 const send=async line=>control.evaluate(line=>window.fixtureChannel.postMessage({type:'line',line}),line);
 const say=async(id,text)=>send('@id='+id+';display-name=Viewer;user-id=12;color=#ffffff;tmi-sent-ts='+Date.now()+' :viewer!viewer@viewer.tmi.twitch.tv PRIVMSG #garden :'+text);
 const row=(p,id)=>p.locator('[data-message-id$=":'+id+'"]');
 const a=await open(true);
 await control.waitForFunction(()=>window.fixtureJoined===1);
 await say('deleted','gone');await row(a,'deleted').waitFor();
 await say('command','!hype');await row(a,'command').waitFor();
 await a.locator('#overlay-root[data-trigger-effect=pulse]').waitFor();
 await send('@target-msg-id=deleted :tmi.twitch.tv CLEARMSG #garden :gone');
 await row(a,'deleted').waitFor({state:'detached'});
 const normal=await open(false),late=await open(true);
 await row(late,'command').waitFor();
 assert.equal(await row(late,'deleted').count(),0);
 assert.equal(await normal.locator('.overlay-chat-message').count(),0);
 assert.equal(await late.locator('#overlay-root[data-trigger-effect]').count(),0);
 await say('live','hello');
 await Promise.all([a,normal,late].map(p=>row(p,'live').waitFor()));
 await a.close();await late.close();
 // A normal subscriber keeps the connection alive. Reopening a recent-chat
 // reader must not recover messages after all opted-in readers have left.
 await normal.waitForTimeout(250);
 await say('not-retained','hello again');await row(normal,'not-retained').waitFor();
 const fresh=await open(true);
 await fresh.waitForTimeout(300);
 assert.equal(await fresh.locator('.overlay-chat-message').count(),0);
 await say('fresh','new message');await row(fresh,'fresh').waitFor();
 assert.equal(workerLoads,1);assert.equal(await control.evaluate(()=>window.fixtureJoined),1);
 assert.deepEqual(errors,[]);
 console.log('PASS: actual built SharedWorker, opt-in late chat replay, moderation deletion, no command replay, normal subscriber isolation, purge on final opt-in close, one upstream connection');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
