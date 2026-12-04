// Real source screenshots over a green key color and actual Studio hot toggles.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-crisp-key',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
const pixels=(png,rect)=>JSON.parse(execFileSync('python3',['-c',`from PIL import Image
import sys,io,json,math
im=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGB")
x,y,w,h=map(float,sys.argv[1:]); l,t,r,b=math.floor(x)-2,math.floor(y)-2,math.ceil(x+w)+2,math.ceil(y+h)+2
outside=0
for j in range(im.height):
 for i in range(im.width):
  if not (l<=i<r and t<=j<b) and im.getpixel((i,j))!=(0,255,0):outside+=1
inside=im.getpixel((math.floor(x+w/2),math.floor(y)+3))
print(json.dumps({"outsideNonKey":outside,"inside":inside}))`,...['x','y','width','height'].map(k=>String(rect[k]))],{input:png,encoding:'utf8'}));
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:600,height:400},deviceScaleFactor:1});
 const base=server.resolvedUrls.local[0],errors=[];
 const page=async(path)=>{const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base+path);return p;};
 const chat=await page('chat.html?live=0&chatCrispKey=1&background=50&shadow=strong&radius=20&edgeFade=20&enter=none&ttl=120');
 const normal=await page('chat.html?live=0&background=50&shadow=strong&radius=20&enter=none&ttl=120');
 await chat.evaluate(()=>{
  const bc=new BroadcastChannel('myrqyry-overlay-kit-v1');bc.postMessage({type:'message',message:{id:'key',timestamp:Date.now(),platform:'twitch',user:{name:'Fox',badges:[]},parts:[{type:'text',text:'Crisp capture test'}]}});bc.close();
 });
 const row=p=>p.locator('[data-message-id="key"]');
 const metrics=async p=>{
  await p.bringToFront();await row(p).waitFor();
  await p.evaluate(()=>document.body.style.background='#00ff00');
  const style=await row(p).evaluate(e=>{const s=getComputedStyle(e);return {background:s.backgroundColor,radius:s.borderRadius,shadow:s.boxShadow,textShadow:s.textShadow,outline:s.outlineStyle,mask:getComputedStyle(document.querySelector('#overlay-root')).maskImage};});
  return {style,pixels:pixels(await p.screenshot(),await row(p).boundingBox())};
 };
 const a=await metrics(chat),b=await metrics(normal);
 assert.deepEqual(a.style,{background:'rgb(16, 18, 27)',radius:'0px',shadow:'none',textShadow:'none',outline:'solid',mask:'none'});
 assert.equal(a.pixels.outsideNonKey,0);assert.ok(b.pixels.outsideNonKey>0);
 assert.equal(b.style.radius,'20px');
 const studio=await context.newPage();await studio.setViewportSize({width:1440,height:1000});studio.on('pageerror',e=>errors.push(e.message));
 await studio.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:true,avatars:false,events:true})));
 await studio.goto(base+'?background=50&shadow=strong&radius=20&eventDuration=30&eventMotion=none&eventExit=none&eventStyle=ink-wash');
 await studio.locator('#edit-chat').click();await studio.locator('#chat-preview[data-preview-ready=true]').waitFor();
 const cf=studio.frameLocator('#chat-preview');
 await cf.locator('.overlay-chat-message').first().waitFor();
 await studio.bringToFront();await studio.locator('#search-options').fill('crisp edges');
 await studio.locator('#opt-chatCrispKey').check({timeout:5000});
 await cf.locator('body[data-crisp-key=true]').waitFor();
 const current=cf.locator('.overlay-chat-message').first();
 assert.equal(await current.evaluate(e=>getComputedStyle(e).borderRadius),'0px');
 assert.equal(await current.evaluate(e=>getComputedStyle(e).boxShadow),'none');
 const url=new URL(await studio.locator('#chat-url').evaluate(e=>e.href));
 assert.equal(url.searchParams.get('chatCrispKey'),'1');assert.equal(url.searchParams.get('background'),'50');assert.equal(url.searchParams.get('radius'),'20');
 await studio.locator('#opt-chatCrispKey').uncheck();
 await cf.locator('body:not([data-crisp-key])').waitFor();
 await cf.locator('.overlay-chat-message').first().waitFor();
 assert.equal(await cf.locator('.overlay-chat-message').first().evaluate(e=>getComputedStyle(e).borderRadius),'20px');
 await studio.locator('#edit-events').click();await studio.locator('#events-preview[data-preview-ready=true]').waitFor();
 await studio.locator('#search-options').fill('crisp edges');await studio.locator('#opt-eventCrispKey').check({timeout:5000});
 const ef=studio.frameLocator('#events-preview');
 await studio.evaluate(()=>{
  const f=document.querySelector('#events-preview');f.contentWindow.postMessage({type:'overlay-kit-event-preview',replace:true,signal:{schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'test'},event:{type:'raid',id:'crisp-raid',occurredAtMs:Date.now(),receivedAtMs:Date.now()},actor:{platform:'twitch',username:'fox',displayName:'Fox'},measurements:{count:42}}},location.origin);
 });
 const alert=ef.locator('.overlay-event-alert[data-event-type=raid]');await alert.waitFor();
 assert.deepEqual(await alert.evaluate(e=>{const s=getComputedStyle(e);return [s.backgroundColor,s.borderRadius,s.boxShadow,s.animationName]}),['rgb(23, 39, 34)','0px','none','none']);
 assert.equal(await ef.locator('.overlay-events').getAttribute('data-style'),'soft');
 assert.equal(new URL(await studio.locator('#events-url').evaluate(e=>e.href)).searchParams.get('eventCrispKey'),'1');
 assert.equal(await normal.locator('body').getAttribute('data-crisp-key'),null);
 assert.deepEqual(errors,[]);
 console.log({crispPixels:a.pixels,normalPixels:b.pixels,chatRestored:true,eventCrisp:true,settingsPreserved:true,sourceIsolation:true});
}finally{await browser?.close();await server.close();}
