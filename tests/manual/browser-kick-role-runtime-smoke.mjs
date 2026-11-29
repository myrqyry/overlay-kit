// Real upstream role acquisition through the generated HTTP handler;
// synthetic Kick socket and channel metadata; no artwork stored in the repo.
import assert from 'node:assert/strict';
import {resolve,extname} from 'node:path';
import {existsSync,statSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:http';
import handler from '../../api/kick-roles.js';
const root=resolve(import.meta.dirname,'../..'),dist=resolve(root,'dist-pages');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const service=createServer(handler);
await new Promise(r=>service.listen(0,'127.0.0.1',r));
const endpoint='http://127.0.0.1:'+service.address().port+'/api/kick-roles';
let browser;
try{
 // Acquire once using the actual production handler. Keep the data in memory
 // and hold its delivery until an actual chat message is visible.
 const response=await fetch(endpoint);
 assert.equal(response.status,200);
 const catalog=await response.json();
 assert.ok(catalog.roles.moderator&&catalog.roles.verified);
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:640,height:360}}),errors=[],sockets=[];
 let release,requests=0;
 const gate=new Promise(r=>release=r),origin='https://myrqyry.github.io',prefix='/overlay-kit/';
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin===origin&&u.pathname.startsWith(prefix)){
   const path=resolve(dist,u.pathname.slice(prefix.length)||'index.html');
   if(!path.startsWith(dist+'/')||!existsSync(path)||!statSync(path).isFile())return r.fulfill({status:404,body:'missing'});
   return r.fulfill({path,contentType:{'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain'}[extname(path)]});
  }
  const headers={'access-control-allow-origin':'*','content-type':'application/json'};
  if(u.href==='https://overlaykit.vercel.app/api/kick-roles'){
   requests++;await gate;return r.fulfill({headers,json:catalog});
  }
  if(u.href==='https://myrqyry.github.io/chatbus/kick-public-transport.json')return r.fulfill({headers,json:{schema:1,provider:'pusher',appKey:'fixturekey123',cluster:'us2',observedAt:new Date().toISOString()}}); // gitleaks:allow — intercepted fixture only.
  if(u.href==='https://kick.com/api/v2/channels/garden')return r.fulfill({headers,json:{id:20,slug:'garden',chatroom:{id:30},livestream:null,subscriber_badges:[]}});
  return r.fulfill({status:404,headers,json:{}});
 });
 await ctx.routeWebSocket(/wss:\/\/ws-us2\.pusher\.com\/app\/fixturekey123/,ws=>{
  sockets.push(ws);ws.onMessage(raw=>{const m=JSON.parse(String(raw));if(m.event==='pusher:subscribe')ws.send(JSON.stringify({event:'pusher_internal:subscription_succeeded',channel:m.data.channel,data:'{}'}));});
  ws.send(JSON.stringify({event:'pusher:connection_established',data:'{}'}));
 });
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+prefix+'chat.html?source=kick:garden&sharedChat=0&ttl=60');
 for(let i=0;i<100&&(!sockets.length||!requests);i++)await page.waitForTimeout(100);
 assert.equal(sockets.length,1);assert.equal(requests,1);
 sockets[0].send(JSON.stringify({event:'App\\Events\\ChatMessageEvent',channel:'chatrooms.30.v2',data:JSON.stringify({id:'role-runtime',chatroom_id:30,content:'hello',created_at:new Date().toISOString(),sender:{id:17,username:'viewer',identity:{badges:[{type:'moderator',text:'Moderator'},{type:'verified',text:'Verified'}]}}})}));
 const row=page.locator('.overlay-chat-message').first();
 await row.waitFor({timeout:10000});
 await row.locator('[data-badge-fallback]').nth(1).waitFor();
 assert.deepEqual(await row.locator('[data-badge-fallback]').allTextContents(),['MOD','VERIFIED']);
 await row.evaluate(e=>e.dataset.probeIdentity='preserved');
 release();
 const imgs=row.locator('img.overlay-badge[data-provider=kick]');
 await imgs.nth(1).waitFor();
 const pixels=await imgs.evaluateAll(async all=>Promise.all(all.map(async img=>{
  await img.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=20;
  const c=canvas.getContext('2d');c.drawImage(img,0,0,20,20);const p=c.getImageData(0,0,20,20).data;
  let n=0;for(let i=3;i<p.length;i+=4)if(p[i]>0)n++;return {role:img.alt,pixels:n};
 })));
 assert.deepEqual(pixels.map(x=>x.role),['Moderator','Verified']);
 assert.ok(pixels.every(x=>x.pixels>100));assert.equal(await row.getAttribute('data-probe-identity'),'preserved');
 assert.equal(await page.locator('.overlay-chat-message').count(),1);
 assert.equal(requests,1);assert.deepEqual(errors,[]);
 console.log('PASS: real upstream acquisition, built Pages Kick fixture, immediate text then visible role art, same row, one request',pixels);
}finally{await browser?.close();await new Promise(r=>service.close(r));}
