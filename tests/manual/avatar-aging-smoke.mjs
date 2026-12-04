// Actual browser source canvas: age using an injected monotonic offset, but
// run the rest/walk animation on the real RAF clock.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-avatar-aging',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-background-timer-throttling']});
 const context=await browser.newContext({viewport:{width:800,height:300},deviceScaleFactor:1}),errors=[];
 await context.addInitScript(()=>{
  const nativeNow=performance.now.bind(performance);window.agingOffset=0;
  Object.defineProperty(performance,'now',{value:()=>nativeNow()+window.agingOffset});
  const proto=CanvasRenderingContext2D.prototype,clear=proto.clearRect,label=proto.fillText;
  window.agingFrames=0;window.agingLabels=[];
  proto.clearRect=function(...args){if(this.canvas.dataset.avatarScene==='true'){window.agingFrames++;window.agingLabels=[];}return clear.apply(this,args);};
  proto.fillText=function(text,...args){if(this.canvas.dataset.avatarScene==='true')window.agingLabels.push(text);return label.call(this,text,...args);};
 });
 const base=server.resolvedUrls.local[0];
 const page=async path=>{const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base+path);return p;};
 const ordinary=await page('avatars.html?live=0&avatarViewerColors=1');
 const aging=await page('avatars.html?live=0&avatarInactivityMinutes=10&avatarViewerColors=1&avatarSize=72');
 await aging.bringToFront();
 const send=id=>aging.evaluate(id=>{
   const bc=new BroadcastChannel('myrqyry-overlay-kit-v1');
   bc.postMessage({type:'message',message:{id,timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'twitch:garden',user:{id:'fox',name:'Fox',username:'fox',color:'#123456',badges:[]},parts:[{type:'text',text:'hello'}]}});bc.close();
 },id);
 const center=()=>aging.evaluate(()=>{
  const c=document.querySelector('canvas[data-avatar-scene]'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let sum=0,n=0;for(let i=0;i<d.length;i+=4)if(d[i]===18&&d[i+1]===52&&d[i+2]===86&&d[i+3]===255){sum+=(i/4)%c.width;n++;}
  return n?sum/n:null;
 });
 const empty=()=>aging.waitForFunction(()=>{const c=document.querySelector('canvas[data-avatar-scene]');return !c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0);});
 const rest=()=>aging.waitForFunction(()=>window.agingLabels.includes('z'));
 await send('first');await aging.waitForFunction(()=>window.agingLabels.includes('Fox'));
 await aging.evaluate(()=>window.agingOffset+=600001);await rest();
 const start=await center();assert.notEqual(start,null);
 await aging.waitForTimeout(1750);
 const mid=await center();assert.notEqual(mid,null);assert.ok(Math.abs(mid-start)>20);
 assert.ok(start<400?mid<start:mid>start);
 // A fresh message interrupts the walk and restores the existing body.
 await send('return');await aging.waitForFunction(()=>window.agingLabels.includes('Fox')&&!window.agingLabels.includes('z'));
 await aging.waitForTimeout(250);assert.notEqual(await center(),null);
 await aging.evaluate(()=>window.agingOffset+=600001);await rest();
 await empty();await aging.waitForTimeout(500);const frames=await aging.evaluate(()=>window.agingFrames);
 await aging.waitForTimeout(300);assert.equal(await aging.evaluate(()=>window.agingFrames),frames);
 // Default source never ages, even with the same elapsed time.
 await ordinary.bringToFront();await ordinary.evaluate(()=>window.agingOffset+=1200000);
 await ordinary.waitForFunction(()=>window.agingLabels.includes('Fox'));await ordinary.waitForTimeout(200);
 assert.ok(await ordinary.locator('canvas[data-avatar-scene]').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)));
 const studio=await context.newPage();studio.on('pageerror',e=>errors.push(e.message));await studio.setViewportSize({width:1440,height:1000});
 await studio.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:false,avatars:true,events:false})));
 await studio.goto(base);await studio.locator('#edit-avatars').click();await studio.locator('#avatars-preview[data-preview-ready=true]').waitFor();
 await studio.locator('#search-options').fill('Inactivity timeout');
 const control=studio.locator('#opt-avatarInactivityMinutes');assert.equal(await control.inputValue(),'0');
 await control.evaluate(el=>{el.value='20';el.dispatchEvent(new Event('change',{bubbles:true}));});
 assert.equal(new URL(await studio.locator('#avatars-url').evaluate(e=>e.href)).searchParams.get('avatarInactivityMinutes'),'20');
 assert.deepEqual(errors,[]);
 console.log({rest:true,walkStart:start,walkIntermediate:mid,returnInterrupted:true,finalPixelsCleared:true,rafStopped:true,defaultSourceRetained:true,studioUrlRoundTrip:true});
}finally{await browser?.close();await server.close();}
