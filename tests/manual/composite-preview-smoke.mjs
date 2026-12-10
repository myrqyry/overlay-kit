// Real Studio composite, local screenshot, same iframe identities and source isolation.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
import {execFileSync} from 'node:child_process';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-composite-preview',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
const views=['wall','chat','avatars','events'];
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 const studio=await context.newPage(),source=await context.newPage(),errors=[];
 for(const p of [studio,source])p.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];
 await source.goto(base+'chat.html?live=0');
 await studio.addInitScript(()=>{
  localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:true,chat:true,avatars:true,events:true}));
  localStorage.setItem('myrqyry-overlay-kit-preview-canvases-v1',JSON.stringify({chat:{mode:'fixed',width:420,height:900,backdrop:'dark'}}));
  const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
  window.blobEvidence={created:[],revoked:[]};
  URL.createObjectURL=file=>{const url=create(file);window.blobEvidence.created.push(url);return url;};
  URL.revokeObjectURL=url=>{window.blobEvidence.revoked.push(url);revoke(url);};
 });
 await studio.goto(base);
 for(const v of views)await studio.locator('#'+v+'-preview[data-preview-ready=true]').waitFor({state:'attached'});
 await studio.locator('#edit-chat').click();
 assert.equal(await studio.locator('#preview-size').inputValue(),'420x900');
 await studio.evaluate(views=>{for(const v of views)document.getElementById(v+'-preview').contentWindow.compositeIdentity=v;},views);
 const stored=await studio.evaluate(()=>localStorage.getItem('myrqyry-overlay-kit-preview-canvases-v1'));
 const links=await studio.evaluate(views=>views.map(v=>document.getElementById(v+'-url').href),views);
 await studio.locator('#composite-preview').click();
 assert.equal(await studio.locator('#preview-size').inputValue(),'1280x720');
 assert.equal(await studio.locator('#preview-size').isDisabled(),true);
 await studio.waitForFunction(views=>views.every(v=>document.getElementById(v+'-preview').getBoundingClientRect().width>0),views);
 const geometry=await studio.evaluate(views=>views.map(v=>{
  const f=document.getElementById(v+'-preview'),r=f.getBoundingClientRect();
  return {x:r.x,y:r.y,w:r.width,h:r.height,sourceW:f.contentWindow.innerWidth,sourceH:f.contentWindow.innerHeight,identity:f.contentWindow.compositeIdentity};
 }),views);
 for(const [i,g] of geometry.entries()){
  assert.equal(g.identity,views[i]);assert.equal(g.sourceW,1280);assert.equal(g.sourceH,720);
  assert.ok(Math.abs(g.x-geometry[0].x)<1&&Math.abs(g.y-geometry[0].y)<1&&Math.abs(g.w-geometry[0].w)<1&&Math.abs(g.h-geometry[0].h)<1);
 }
 assert.ok(Math.abs(geometry[0].w/geometry[0].h-16/9)<.01);
 await studio.locator('#preview-backdrop').selectOption('green');
 assert.equal(await studio.locator('#composite-stage').getAttribute('data-backdrop'),'green');
 const png=Buffer.from(await studio.evaluate(()=>{
  const c=document.createElement('canvas');c.width=160;c.height=90;const ctx=c.getContext('2d');ctx.fillStyle='#663399';ctx.fillRect(0,0,160,90);return c.toDataURL('image/png').split(',')[1];
 }),'base64');
 await studio.locator('#preview-image-file').setInputFiles({name:'local-gameplay.png',mimeType:'image/png',buffer:png});
 await studio.waitForFunction(()=>{const img=document.querySelector('#composite-image');return !img.hidden&&img.complete&&img.naturalWidth===160;});
 await studio.locator('#inspector-test').click();
 await studio.locator('#send-sample').click();
 await studio.frameLocator('#chat-preview').locator('[data-message-id]').first().waitFor({state:'attached'});
 await studio.frameLocator('#events-preview').locator('.overlay-event-alert').waitFor({state:'attached'});
 await studio.locator('#send-burst').click();
 await studio.frameLocator('#wall-preview').locator('[data-wall-item]').first().waitFor({state:'attached'});
 assert.equal(await source.locator('[data-message-id]').count(),0);
 assert.deepEqual(await studio.evaluate(views=>views.map(v=>document.getElementById(v+'-url').href),views),links);
 const shot=await studio.locator('#composite-backdrop').screenshot();
 const count=Number(execFileSync('python3',['-c','from PIL import Image\nimport io,sys\nim=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGB")\nprint(sum(1 for r,g,b in im.getdata() if abs(r-102)<3 and abs(g-51)<3 and abs(b-153)<3))'],{input:shot,encoding:'utf8'}));
 assert.ok(count>1000,'visible local backdrop pixels');
 const first=await studio.locator('#composite-image').getAttribute('src');
 await studio.locator('#preview-image-file').setInputFiles({name:'replacement.png',mimeType:'image/png',buffer:png});
 await studio.waitForFunction(first=>document.querySelector('#composite-image').src!==first,first);
 await studio.locator('#clear-preview-image').click();
 assert.equal(await studio.locator('#composite-image').getAttribute('src'),null);
 const blobs=await studio.evaluate(()=>window.blobEvidence);
 assert.equal(blobs.created.length,2);assert.deepEqual(blobs.created,blobs.revoked);
 await studio.locator('#composite-preview').click();
 assert.equal(await studio.locator('#preview-size').inputValue(),'420x900');
 assert.equal(await studio.locator('#preview-backdrop').inputValue(),'dark');
 assert.equal(await studio.evaluate(()=>localStorage.getItem('myrqyry-overlay-kit-preview-canvases-v1')),stored);
 assert.deepEqual(await studio.evaluate(views=>views.map(v=>document.getElementById(v+'-preview').contentWindow.compositeIdentity),views),views);
 await studio.locator('#composite-preview').click();
 await studio.locator('#compare-previews').click();
 assert.equal(await studio.locator('#preview-grid').getAttribute('data-composite'),'false');
 assert.equal(await studio.locator('#preview-grid').getAttribute('data-compare'),'true');
 await studio.locator('#composite-preview').click();
 await studio.locator('#edit-avatars').hover();
 await studio.locator('#enable-avatars').uncheck();
 await studio.waitForFunction(()=>document.querySelector('#avatars-preview').src==='about:blank');
 assert.equal(await studio.locator('.preview-card[data-view=avatars]').isVisible(),false);
 assert.deepEqual(errors,[]);
 console.log({sameFourFrames:true,aligned720p:true,localBackdropPixels:count,urlsRevoked:2,ordinarySourceIsolated:true,sourceLinksUnchanged:true,individualCanvasRestored:true,compareAndDisable:true});
}finally{await browser?.close();await server.close();}
