import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer as httpServer} from 'node:http';
import {createServer,preview} from 'vite';
import {readFileSync} from 'node:fs';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-recursion-smoke',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
const cross=httpServer((_req,res)=>{res.setHeader('Content-Type','image/svg+xml');res.end(readFileSync(resolve(root,'public/assets/heart.svg')));});
await new Promise(r=>cross.listen(0,'127.0.0.1',r));
let browser,prod;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:640,height:360}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]+'notice.txt');
 const result=await page.evaluate(async crossUrl=>{
  const {createEmoteWall}=await import('/src/views.ts');
  document.body.style.cssText='margin:0;background:transparent;';
  const root=document.createElement('div');root.style.cssText='position:relative;width:640px;height:360px;overflow:hidden;';document.body.replaceChildren(root);
  const raf=window.requestAnimationFrame.bind(window);let ticks=0;
  window.requestAnimationFrame=cb=>raf(t=>{if(cb.name==='tick')ticks++;cb(t);});
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const wall=createEmoteWall(root,{wallField:'recursion',motion:'orbit',wallDistance:95,wallSpeed:1,wallTrailHalfLife:.2,wallTrailResolution:100,wallTrailOpacity:90,wallTrailDensity:25,size:48,ttlMs:60000,maxActive:100});
  const packet=(id,url)=>({id,sourceId:'twitch:fixture',timestamp:1,user:{id,name:id,username:id,badges:[]},parts:[{type:'emote',emote:{id,code:id,url,overlays:[],modifiers:[]}}]});
  for(const [i,name] of ['smile','hat','heart'].entries())wall.receive(packet('head'+i,'/assets/'+name+'.svg'));
  const images=[...root.querySelectorAll('.overlay-wall-item img')];await Promise.all(images.map(i=>i.decode()));
  const canvas=root.querySelector('.overlay-wall-recursion'),ctx=canvas.getContext('2d');
  const alphaCount=()=>{const p=ctx.getImageData(0,0,canvas.width,canvas.height).data;let n=0;for(let i=3;i<p.length;i+=4)if(p[i]>16)n++;return n;};
  await wait(1150);
  const first=[...root.querySelectorAll('.overlay-wall-item')].map(e=>e.style.translate+' '+e.style.rotate);
  const pixels=alphaCount();
  await wait(200);
  const second=[...root.querySelectorAll('.overlay-wall-item')].map(e=>e.style.translate+' '+e.style.rotate);
  const moved=first.every((x,i)=>x!==second[i]);
  const preserved=images.every(e=>e.isConnected);
  wall.removeUser({userId:'head0',sourceId:'twitch:fixture'});
  const cleared=alphaCount()===0,remaining=wall.snapshot().length;
  await wait(100);const restamped=alphaCount()>0;
  wall.configure({wallTrailResolution:50});const scaled=[canvas.width,canvas.height];
  wall.clear();const empty=alphaCount()===0;await wait(150);const before=ticks;await wait(200);const idle=ticks===before;
  for(let i=0;i<70;i++)wall.receive(packet('stress'+i,'/assets/smile.svg'));
  await Promise.all([...root.querySelectorAll('.overlay-wall-item img')].map(i=>i.decode()));
  await wait(1000);
  const stressHeads=root.querySelectorAll('.overlay-wall-item').length;
  const movingHeads=[...root.querySelectorAll('.overlay-wall-item')].filter(e=>e.style.rotate).length;
  const reads={bounds:0,offset:0};
  const rect=HTMLElement.prototype.getBoundingClientRect;
  const offset=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'offsetWidth');
  HTMLElement.prototype.getBoundingClientRect=function(){reads.bounds++;return rect.call(this);};
  Object.defineProperty(HTMLElement.prototype,'offsetWidth',{...offset,get(){reads.offset++;return offset.get.call(this);}});
  await wait(350);
  HTMLElement.prototype.getBoundingClientRect=rect;
  Object.defineProperty(HTMLElement.prototype,'offsetWidth',offset);
  wall.clear();
  // Natural expiry leaves a fading tail, then clears it and stops scheduling.
  wall.configure({ttlMs:700,wallTrailHalfLife:.2});
  wall.receive(packet('natural','/assets/heart.svg'));
  await root.querySelector('.overlay-wall-item img').decode();
  await wait(500);const naturalVisible=alphaCount()>0;
  await wait(2200);const naturalExpired=wall.snapshot().length===0&&alphaCount()===0;
  const naturalTicks=ticks;await wait(200);const naturalIdle=ticks===naturalTicks;
  wall.configure({ttlMs:60000});
  wall.receive(packet('cross',crossUrl));await root.querySelector('.overlay-wall-item img').decode();
  await wait(350);
  let tainted=false;try{alphaCount();}catch(e){tainted=e.name==='SecurityError';}
  const crossStart=ticks;await wait(200);const crossContinued=ticks>crossStart&&root.querySelector('.overlay-wall-item img').isConnected;
  wall.configure({wallField:'none'});
  const disabled=!root.querySelector('canvas')&&root.querySelector('.overlay-wall-item').dataset.motion==='orbit'&&!root.querySelector('.overlay-wall-item').style.rotate;
  wall.dispose();const disposed=root.childElementCount===0;
  return {pixels,moved,preserved,cleared,remaining,restamped,scaled,empty,idle,stressHeads,movingHeads,reads,naturalVisible,naturalExpired,naturalIdle,tainted,crossContinued,disabled,disposed};
 },'http://127.0.0.1:'+cross.address().port+'/art.svg');
 console.log('Live renderer',result);
 assert.ok(result.pixels>1000&&result.moved&&result.preserved&&result.cleared&&result.restamped&&result.empty&&result.idle&&result.naturalVisible&&result.naturalExpired&&result.naturalIdle&&result.tainted&&result.crossContinued&&result.disabled&&result.disposed);
 assert.equal(result.stressHeads,70);assert.equal(result.movingHeads,64);assert.deepEqual(result.reads,{bounds:0,offset:0});
 assert.equal(result.remaining,2);assert.deepEqual(result.scaled,[320,180]);
 await page.close();

 // Actual built editor/iframe, no live service required. The existing synthetic
 // preview injection path exercises real URL settings and lifecycle wiring.
 prod=await preview({root,preview:{host:'127.0.0.1',port:0},logLevel:'error'});
 const studio=await browser.newPage({viewport:{width:1280,height:720}});
 studio.on('pageerror',e=>errors.push(e.message));
 await studio.goto(prod.resolvedUrls.local[0]);
 await studio.locator('#edit-wall').click();
 await studio.locator('#search-options').fill('Interactive field');
 await studio.locator('#opt-wallField').selectOption('recursion');
 const frame=studio.frameLocator('#wall-preview');
 await frame.locator('.overlay-wall-recursion').waitFor();
 await studio.locator('#send-burst').evaluate(e=>e.click());
 await frame.locator('.overlay-wall-item').first().waitFor();
 await frame.locator('.overlay-wall-recursion').evaluate(async c=>{
  const ctx=c.getContext('2d');for(let i=0;i<40;i++){
   const p=ctx.getImageData(0,0,c.width,c.height).data;if(p.some((v,i)=>i%4===3&&v>16))return;
   await new Promise(r=>setTimeout(r,100));
  }throw Error('No feedback pixels in built preview');
 });
 assert.equal(new URL(await studio.locator('#wall-url').evaluate(e=>e.href)).searchParams.get('wallField'),'recursion');
 await studio.locator('#search-options').fill('Feedback rotation');await studio.locator('#opt-wallTrailTwist').waitFor();
 await studio.locator('#opt-wallTrailTwist').evaluate(e=>{e.value='25';e.dispatchEvent(new Event('change',{bubbles:true}));});
 assert.equal(new URL(await studio.locator('#wall-url').evaluate(e=>e.href)).searchParams.get('wallTrailTwist'),'25');
 await studio.locator('#search-options').fill('Interactive field');await studio.locator('#opt-wallField').selectOption('none');
 await frame.locator('.overlay-wall-recursion').waitFor({state:'detached'});
 assert.deepEqual(errors,[]);
 console.log('PASS: built editor setting, real preview feedback pixels, URL controls, disable; multiple heads, moderation, idle, cross-origin non-CORS artwork and cleanup');
}finally{await browser?.close();await server.close();await new Promise(r=>cross.close(r));if(prod)await new Promise(r=>prod.httpServer.close(r));}
