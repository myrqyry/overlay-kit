// Real Chromium compositing of the production wall material and live options.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const server=await createServer({root,server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:640,height:400},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]+'notice.txt');
 await page.evaluate(async()=>{
  const {createEmoteWall}=await import('/src/views.ts');
  const style=document.createElement('link');style.rel='stylesheet';style.href='/src/wall-style-packs.css';document.head.append(style);
  document.body.style.cssText='margin:0;min-height:1800px;background:#fff';
  const root=document.createElement('div');root.id='proof';root.style.cssText='position:relative;width:640px;height:360px;overflow:hidden;background:#eee';
  document.body.replaceChildren(root);
  const wall=createEmoteWall(root,{wallStyle:'boiling-ink',motion:'none',enter:'none',exit:'none',ttlMs:60000,size:100,maxActive:3});
  wall.receive({id:'ink',timestamp:1,user:{name:'Viewer',badges:[]},parts:[{type:'emote',emote:{id:'heart',code:'heart',url:'/assets/heart.svg',overlays:[],modifiers:[]}}]});
  window.proof={wall,root};
  await root.querySelector('img').decode();
 });
 const filter=()=>page.locator('#proof').evaluate(el=>el.style.getPropertyValue('--wall-boil-filter'));
 const a=await filter();await page.waitForTimeout(300);assert.equal(await filter(),a);
 const visual=page.locator('#proof .overlay-wall-visual > .overlay-emote').first();
 assert.match(await visual.evaluate(el=>getComputedStyle(el).filter),/overlay-boil-/);
 const originalPixels=await page.locator('#proof').screenshot();
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.waitForFunction(a=>window.proof.root.style.getPropertyValue('--wall-boil-filter')!==a,a);
 // Freeze the exact current phase just long enough for capture using the
 // off-screen scheduler separately below; sample live output first.
 const livePixels=await page.locator('#proof').screenshot();
 assert.notDeepEqual(livePixels,originalPixels,'animated material should visibly alter pixels');
 await page.evaluate(()=>window.scrollTo(0,1000));await page.waitForTimeout(250);
 const stopped=await filter();await page.waitForTimeout(400);assert.equal(await filter(),stopped);
 await page.evaluate(()=>window.scrollTo(0,0));await page.waitForFunction(v=>window.proof.root.style.getPropertyValue('--wall-boil-filter')!==v,stopped);
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(v=>window.proof.root.style.getPropertyValue('--wall-boil-filter')===v,a);
 const reducedPixels=await page.locator('#proof').screenshot();
 assert.deepEqual(reducedPixels,originalPixels,'reduced motion must restore the static phase');
 await page.evaluate(()=>window.proof.wall.configure({wallStyle:'original'}));
 assert.equal(await page.locator('[data-wall-boil-resource]').count(),0);
 assert.equal(await page.locator('#proof .overlay-emote img').count(),1);
 await page.evaluate(()=>window.proof.wall.dispose());assert.equal(await page.locator('#proof').evaluate(el=>el.childElementCount),0);
 assert.deepEqual(errors,[]);
 console.log('BOILING_INK_CHROMIUM_PASS visible pixels, reduced motion, offscreen stop/resume, hot style switch and disposal');
}finally{await browser?.close();await server.close();}
