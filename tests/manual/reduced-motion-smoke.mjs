// Real source pages, native Chromium media preference changes, no provider accounts.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-reduced-motion',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const context=await browser.newContext({viewport:{width:800,height:450},reducedMotion:'no-preference'});
 await context.addInitScript(()=>{
  const native=window.matchMedia.bind(window);
  window.motionQueryCount=0;
  window.fieldDraws=0;
  const clear=CanvasRenderingContext2D.prototype.clearRect;
  CanvasRenderingContext2D.prototype.clearRect=function(...args){
   if(this.canvas.classList.contains('overlay-wall-constellation'))window.fieldDraws++;
   return clear.apply(this,args);
  };
  window.motionChanges=[];
  window.matchMedia=query=>{
   const media=native(query);
   if(query==='(prefers-reduced-motion: reduce)'){
    window.motionQueryCount++;window.motionMedia=media;
    media.addEventListener('change',event=>window.motionChanges.push(event.matches));
   }
   return media;
  };
 });
 const base=server.resolvedUrls.local[0],errors=[];
 const page=async path=>{const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base+path);return p;};
 const chat=await page('chat.html?live=0&letterEnter=typewriter&letterEnterMs=1200&enter=none&ttl=120');
 const wall=await page('wall.html?live=0&wallField=constellation&motion=still&wallEnter=none&wallTtl=120');
 const collision=await page('wall.html?live=0&motion=collide&wallEnter=none&wallTtl=120');
 await chat.bringToFront();
 const send=async(n)=>chat.evaluate(n=>{
  const bc=new BroadcastChannel('myrqyry-overlay-kit-v1');
  for(let i=0;i<n;i++)bc.postMessage({type:'message',message:{id:'motion-'+i,timestamp:Date.now(),platform:'twitch',user:{name:'moss'+i,badges:[]},parts:[{type:'text',text:'A long enough message for visible typing and a live accessibility change '+i},{type:'emote',emote:{id:'heart',code:'heart',url:'/assets/heart.svg',overlays:[],modifiers:[]}}]}});
  bc.close();
 },n);
 // All three pages must have installed their source listeners before sending.
 await chat.waitForTimeout(350);
 await send(8);
 await chat.locator('.overlay-typewriter-caret').first().waitFor({state:'attached'});
 await wall.locator('[data-wall-item]').first().waitFor({state:'attached'});
 await collision.locator('[data-wall-item]').first().waitFor({state:'attached'});
 await chat.emulateMedia({reducedMotion:'reduce'});
 await chat.waitForFunction(()=>!document.querySelector('.overlay-typewriter-caret')&&Array.from(document.querySelectorAll('.overlay-typewriter-step')).every(e=>e.style.display===''),null,{timeout:5000});
 assert.equal(await chat.evaluate(()=>window.motionQueryCount),1);
 await wall.bringToFront();
 const transforms=()=>wall.evaluate(()=>Array.from(document.querySelectorAll('[data-wall-item]')).map(e=>e.style.transform));
 await wall.waitForFunction(()=>window.fieldDraws>3,null,{timeout:5000});
 await wall.emulateMedia({reducedMotion:'reduce'});
 await wall.waitForFunction(()=>window.motionChanges.at(-1)===true&&Array.from(document.querySelectorAll('[data-wall-item]')).every(e=>!e.style.transform||e.style.transform==='none'),null,{timeout:5000});
 const stationary=await transforms(),stoppedDraws=await wall.evaluate(()=>window.fieldDraws);
 await wall.waitForTimeout(350);assert.deepEqual(await transforms(),stationary);
 assert.equal(await wall.evaluate(()=>window.fieldDraws),stoppedDraws);
 await wall.emulateMedia({reducedMotion:'no-preference'});
 await wall.waitForFunction(before=>window.fieldDraws>before+2,stoppedDraws,{timeout:5000});
 assert.equal(await wall.evaluate(()=>window.motionQueryCount),1);
 await collision.bringToFront();
 await collision.waitForFunction(()=>Array.from(document.querySelectorAll('[data-wall-item]')).some(e=>e.style.translate),null,{timeout:5000});
 await collision.emulateMedia({reducedMotion:'reduce'});
 await collision.waitForFunction(()=>Array.from(document.querySelectorAll('[data-wall-item]')).every(e=>!e.style.translate),null,{timeout:5000});
 await collision.waitForTimeout(200);
 assert.equal(await collision.evaluate(()=>Array.from(document.querySelectorAll('[data-wall-item]')).every(e=>!e.style.translate)),true);
 await collision.emulateMedia({reducedMotion:'no-preference'});
 await collision.waitForFunction(()=>Array.from(document.querySelectorAll('[data-wall-item]')).some(e=>e.style.translate),null,{timeout:5000});
 assert.equal(await collision.evaluate(()=>window.motionQueryCount),1);
 assert.deepEqual(errors,[]);
 console.log({nativeMediaChanges:true,typewriterRevealed:true,constellationStoppedResumed:true,collisionStoppedResumed:true,queriesPerSource:[1,1,1]});
}finally{await browser?.close();await server.close();}
