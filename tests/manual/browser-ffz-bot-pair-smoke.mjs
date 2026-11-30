// Real provider catalogs and artwork; synthetic IRC role assignment.
// No provider membership or artwork is retained in the test files.
import assert from 'node:assert/strict';
import {resolve,extname} from 'node:path';
import {existsSync,statSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const root=resolve(import.meta.dirname,'../..'),dist=resolve(root,'dist-pages');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const ffz='https://api.frankerfacez.com/v1/badges',ivr='https://api.ivr.fi/v2/twitch/badges/global';
const response=await fetch(ffz,{signal:AbortSignal.timeout(10000)});
assert.ok(response.ok);
const catalog=await response.json();
const bot=catalog.badges.find(b=>b.id===2&&b.name==='bot'&&b.replaces==='moderator');
assert.ok(bot);
const username=catalog.users['2'].find(n=>/^[a-zA-Z0-9_]{1,25}$/.test(n));
assert.ok(username);
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:320,height:240}});
 const errors=[];let release,requests=0,joined=0;
 const gate=new Promise(r=>release=r),origin='https://myrqyry.github.io',prefix='/overlay-kit/';
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin===origin&&u.pathname.startsWith(prefix)){
   const path=resolve(dist,u.pathname.slice(prefix.length)||'index.html');
   if(!path.startsWith(dist+'/')||!existsSync(path)||!statSync(path).isFile())return r.fulfill({status:404,body:'missing'});
   return r.fulfill({path,contentType:{'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain'}[extname(path)]});
  }
  if(u.href===ffz){requests++;return r.continue();}
  if(u.href===ivr){await gate;return r.continue();}
  if(u.hostname==='static-cdn.jtvnw.net'&&u.pathname.startsWith('/badges/')||Object.values(bot.urls).includes(u.href))return r.continue();
  return r.fulfill({status:404,headers:{'access-control-allow-origin':'*','content-type':'application/json'},json:{}});
 });
 await ctx.routeWebSocket(/wss:\/\/irc-ws\.chat\.twitch\.tv/,ws=>{
  ws.onMessage(m=>{if(String(m).includes('JOIN #garden')){
   joined++;
   ws.send('@emote-only=0 :tmi.twitch.tv ROOMSTATE #garden\r\n');
   ws.send('@id=ffz-pair-fixture;display-name=Fixture;user-id=123;badges=moderator/1;color=#FFFFFF;tmi-sent-ts='+Date.now()+' :'+username+'!fixture@fixture.tmi.twitch.tv PRIVMSG #garden :Hello\r\n');
  }});
 });
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+prefix+'chat.html?source=twitch:garden&sharedChat=0&ttl=60&badgeOrder=grouped&ffzBotPair=1&enter=none&nameplate=floating&messageOutline=2');
 const row=page.locator('[data-message-id$=ffz-pair-fixture]');await row.waitFor({timeout:15000});
 const ffzImage=row.locator('img[data-provider=ffz][alt=bot]');
 await ffzImage.waitFor({timeout:15000});
 assert.equal(await row.locator('.overlay-ffz-bot-pair').count(),0);
 await row.evaluate(e=>{window.probeContent=e.querySelector('.overlay-message-content');window.probeName=e.querySelector('[data-username]');});
 release();
 const pair=row.locator('.overlay-ffz-bot-pair');await pair.waitFor({timeout:15000});
 const imgs=await pair.locator('img').evaluateAll(async all=>Promise.all(all.map(async img=>{
  await img.decode();const r=img.getBoundingClientRect();
  return {provider:img.dataset.provider,src:img.src,w:img.naturalWidth,h:img.naturalHeight,left:r.left,right:r.right,top:r.top,bottom:r.bottom};
 })));
 assert.deepEqual(imgs.map(i=>i.provider),['twitch','ffz']);
 assert.ok(imgs.every(i=>i.w>0&&i.h>0));assert.ok(imgs[0].right<=imgs[1].left||imgs[1].right<=imgs[0].left,JSON.stringify(imgs.map(({provider,left,right,top,bottom})=>({provider,left,right,top,bottom}))));
 assert.ok(await row.evaluate(e=>window.probeContent===e.querySelector('.overlay-message-content')&&window.probeName===e.querySelector('[data-username]')));
 assert.equal(await page.locator('.overlay-chat-message').count(),1);assert.equal(joined,1);assert.equal(requests,1);assert.deepEqual(errors,[]);
 console.log('PASS: actual Pages runtime, live FFZ and IVR catalogs, native role arrives late, both remote images decoded, same row/content/name',imgs.map(({provider,w,h})=>({provider,w,h})));
}finally{await browser?.close();}
