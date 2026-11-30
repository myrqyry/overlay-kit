// Real Pages build and public Chatterino CDN; synthetic anonymous IRC only.
// Membership is discovered at runtime, not bundled or written to disk.
import assert from 'node:assert/strict';
import {resolve,extname} from 'node:path';
import {existsSync,statSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const root=resolve(import.meta.dirname,'../..'),dist=resolve(root,'dist-pages');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const endpoint='https://api.chatterino.com/badges';
const response=await fetch(endpoint,{signal:AbortSignal.timeout(10000)});
assert.ok(response.ok);
const catalog=await response.json();
const selected=catalog.badges.find(b=>b.users?.length&&b.image3);
assert.ok(selected);
const userId=selected.users[0];
assert.match(userId,/^[1-9][0-9]+$/);
const art=new Set(catalog.badges.flatMap(b=>[b.image1,b.image2,b.image3].filter(Boolean)));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:640,height:360}});
 const errors=[];let release,requests=0,joined=0;
 const gate=new Promise(r=>release=r),origin='https://myrqyry.github.io',prefix='/overlay-kit/';
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin===origin&&u.pathname.startsWith(prefix)){
   const path=resolve(dist,u.pathname.slice(prefix.length)||'index.html');
   if(!path.startsWith(dist+'/')||!existsSync(path)||!statSync(path).isFile())return r.fulfill({status:404,body:'missing'});
   return r.fulfill({path,contentType:{'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain'}[extname(path)]});
  }
  if(u.href===endpoint){requests++;await gate;return r.continue();}
  if(art.has(u.href))return r.continue();
  return r.fulfill({status:404,headers:{'access-control-allow-origin':'*','content-type':'application/json'},json:{}});
 });
 await ctx.routeWebSocket(/wss:\/\/irc-ws\.chat\.twitch\.tv/,ws=>{
  ws.onMessage(m=>{if(String(m).includes('JOIN #garden')){
   joined++;
   ws.send('@emote-only=0 :tmi.twitch.tv ROOMSTATE #garden\r\n');
   for(let i=0;i<2;i++)ws.send('@id=chatterino-fixture-'+i+';display-name=Fixture'+i+';user-id='+userId+';color=#FFFFFF;tmi-sent-ts='+Date.now()+' :fixture'+i+'!fixture@fixture.tmi.twitch.tv PRIVMSG #garden :Hello '+i+'\r\n');
  }});
 });
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+prefix+'chat.html?source=twitch:garden&sharedChat=0&ttl=60&badgeOrder=grouped');
 const rows=page.locator('.overlay-chat-message');
 await rows.nth(1).waitFor({timeout:15000});
 await rows.first().evaluate(e=>{e.dataset.probeIdentity='preserved';window.probeContent=e.querySelector('.overlay-message-content');});
 assert.equal(await page.locator('img[data-provider=chatterino]').count(),0);
 release();
 const badges=page.locator('img[data-provider=chatterino]');
 await badges.first().waitFor({timeout:25000});
 await page.waitForFunction(()=>[...document.querySelectorAll('.overlay-chat-message')].every(r=>r.querySelector('img[data-provider=chatterino]')));
 const images=await badges.evaluateAll(async imgs=>Promise.all(imgs.map(async img=>{await img.decode();return {src:img.src,w:img.naturalWidth,h:img.naturalHeight};})));
 assert.ok(images.every(i=>art.has(i.src)&&i.w>0&&i.h>0));
 assert.equal(await rows.first().getAttribute('data-probe-identity'),'preserved');
 assert.ok(await rows.first().evaluate(e=>window.probeContent===e.querySelector('.overlay-message-content')));
 assert.equal(await rows.count(),2);assert.equal(joined,1);assert.equal(requests,1);assert.deepEqual(errors,[]);
 console.log('PASS: actual Pages runtime, real cross-origin Chatterino catalog and remote artwork, two synthetic chat messages, one request, same content DOM',images.map(({w,h})=>({w,h})));
}finally{await browser?.close();}
