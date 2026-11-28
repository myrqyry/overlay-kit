// Verify actual iframe CSS viewport dimensions, fit, persistence and transparency.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-preview-canvas-smoke',server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];
 await page.goto(base+'?font=20&ttl=120');
 await page.locator('#edit-chat').click();
 await page.locator('#chat-preview[data-preview-ready=true]').waitFor();
 const frame=page.frameLocator('#chat-preview');
 const geometry=()=>page.locator('#chat-preview').evaluate(el=>{
  const stage=el.parentElement,box=stage.parentElement,rect=stage.getBoundingClientRect(),bounds=box.getBoundingClientRect();
  return {width:el.contentWindow.innerWidth,height:el.contentWindow.innerHeight,scale:rect.width/stage.clientWidth,
    fits:rect.left>=bounds.left-.5&&rect.right<=bounds.right+.5&&rect.top>=bounds.top-.5&&rect.bottom<=bounds.bottom+.5,
    aspect:rect.width/rect.height,backdrop:getComputedStyle(stage).backgroundColor,
    transparent:getComputedStyle(el.contentDocument.body).backgroundColor,
    url:el.contentWindow.location.href};
 });
 const waitSize=async(w,h)=>{await page.waitForFunction(([w,h])=>{
  const f=document.querySelector('#chat-preview');return f.contentWindow.innerWidth===w&&f.contentWindow.innerHeight===h;
 },[w,h]);};
 const assertFit=async(w,h)=>{
  await waitSize(w,h);const g=await geometry();
  assert.ok(g.fits,JSON.stringify(g));assert.ok(Math.abs(g.aspect-w/h)<.001);
  assert.ok(g.scale<=1.001);assert.equal(g.transparent,'rgba(0, 0, 0, 0)');return g;
 };
 const before=await geometry();assert.ok(before.width>0&&before.height>0&&before.fits);
 const link=await page.locator('#chat-url').getAttribute('href');
 await page.evaluate(()=>{
  const channel=new BroadcastChannel('myrqyry-overlay-kit-v1');
  channel.postMessage({type:'message',message:{id:'canvas-smoke',timestamp:Date.now(),platform:'twitch',
   user:{name:'moss',badges:[]},parts:[{type:'text',text:'A persistent message to verify live resize.'}]}});
  channel.close();
 });
 const row=frame.locator('[data-message-id=canvas-smoke]');await row.waitFor();
 await row.evaluate(el=>window.canvasProbe=el);
 await page.locator('#preview-size').selectOption('1920x1080');
 const desktop=await assertFit(1920,1080);
 await page.locator('#preview-size').selectOption('custom');
 await page.locator('#preview-width').fill('320');await page.locator('#preview-height').fill('900');
 await page.locator('#preview-apply-size').click();
 const sidebar=await assertFit(320,900);
 await page.locator('#preview-backdrop').selectOption('light');
 assert.equal((await geometry()).backdrop,'rgb(241, 240, 233)');
 assert.equal(await page.locator('#chat-url').getAttribute('href'),link);
 assert.ok(await row.evaluate(el=>window.canvasProbe===el));
 await page.locator('#edit-wall').click();
 assert.equal(await page.locator('#preview-size').inputValue(),'responsive');
 assert.equal(await page.locator('#preview-backdrop').inputValue(),'checker');
 await page.locator('#edit-chat').click();
 assert.equal(await page.locator('#preview-size').inputValue(),'custom');
 assert.equal(await page.locator('#preview-width').inputValue(),'320');
 await page.locator('#compare-previews').click();
 await page.waitForFunction(()=>document.querySelector('#preview-grid').dataset.compare==='true');
 await assertFit(320,900);
 assert.equal(await page.locator('.preview-card:visible').count(),2);
 await page.locator('#compare-previews').click();
 await page.setViewportSize({width:390,height:844});
 await page.waitForFunction(()=>{
  const stage=document.querySelector('#chat-preview').parentElement,rect=stage.getBoundingClientRect(),bounds=stage.parentElement.getBoundingClientRect();
  return rect.width>0&&rect.left>=bounds.left-.5&&rect.right<=bounds.right+.5&&rect.top>=bounds.top-.5&&rect.bottom<=bounds.bottom+.5;
 });
 const mobile=await assertFit(320,900);
 assert.ok(await row.evaluate(el=>window.canvasProbe===el));
 await page.reload();await page.locator('#chat-preview[data-preview-ready=true]').waitFor();
 await assertFit(320,900);
 assert.equal(await page.locator('#preview-backdrop').inputValue(),'light');
 // The actual ordinary source remains transparent and does not inherit the workspace viewport.
 const source=await browser.newPage({viewport:{width:640,height:360}});
 await source.goto(base+'chat.html?live=0');
 assert.deepEqual(await source.evaluate(()=>[innerWidth,innerHeight,getComputedStyle(document.body).backgroundColor]),[640,360,'rgba(0, 0, 0, 0)']);
 await source.close();
 assert.deepEqual(errors,[]);
 console.log({responsive:[before.width,before.height],desktop,sidebar,mobile,persisted:true,sourceUnchanged:true,sameRow:true});
}finally{await browser?.close();await server.close();}
