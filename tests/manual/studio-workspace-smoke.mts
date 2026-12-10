// Built Studio, real browser, local isolated host. No user profiles or accounts.
import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createLiveServer} from '../../server/http';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const dir=mkdtempSync(join(tmpdir(),'overlay-workspace-'));
const host=await createLiveServer({port:0,root:resolve(root,'dist-demo'),restore:false,configPath:join(dir,'channels.json'),oauthFile:join(dir,'oauth.json'),source:{connect(input){input.onStateChange?.('connected');return {close(){}};},emotes:async()=>({complete:true,emotes:{}})},cosmetics:()=>({resolve:async()=>null})});
let browser:any;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true}),errors:string[]=[];
 page.on('pageerror',(e:Error)=>errors.push(e.message));
 await page.addInitScript({content:"Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text}});"});
 await page.goto(host.address);
 await page.locator('#edit-chat').click();
 await page.locator('#chat-preview[data-preview-ready=true]').waitFor({state:'attached'});
 await page.locator('#search-options').fill('Message text size');
 const field=await page.locator('#opt-font').elementHandle();
 const original=await page.locator('#opt-font').inputValue();
 await page.locator('#chat-preview').evaluate((f:HTMLIFrameElement)=>(f.contentWindow as any).studioWorkspaceIdentity=123);
 await page.locator('#inspector-test').click();
 assert.equal(await page.locator('#options-root').isHidden(),true);
 await page.locator('#send-sample').click();
 await page.frameLocator('#chat-preview').locator('.overlay-chat-message').first().waitFor({state:'attached'});
 await page.locator('#inspector-test').focus();await page.keyboard.press('ArrowRight');
 assert.equal(await page.locator('#inspector-output').getAttribute('aria-selected'),'true');
 await page.locator('#inspector-copy-source').click();
 assert.equal(await page.evaluate(()=> (window as any).copied),await page.locator('#chat-url').evaluate((a:HTMLAnchorElement)=>a.href));
 await page.waitForFunction(()=>!document.querySelector('#chat-url')!.getAttribute('href')!.includes('live=0'));
 const pending=page.waitForEvent('download');
 await page.locator('#inspector-download-source').click();
 const download=await pending;assert.equal(download.suggestedFilename(),'overlay-kit-chat.html');
 await page.locator('#inspector-open-stage').click();
 assert.equal(await page.locator('#preview-grid').getAttribute('data-composite'),'true');
 assert.equal(await page.locator('#stage-creative-tools').isVisible(),true);
 await page.locator('#inspector-design').click();
 assert.equal(await page.locator('#opt-font').inputValue(),original);
 assert.equal(await page.locator('#opt-font').evaluate((el:HTMLElement,previous:HTMLElement)=>el===previous,field),true);
 assert.equal(await page.locator('#chat-preview').evaluate((f:HTMLIFrameElement)=>(f.contentWindow as any).studioWorkspaceIdentity),123);
 await page.locator('#arrange-stage').click();
 await page.locator('#stage-layer').selectOption('chat');
 await page.locator('#stage-width').fill('40');await page.locator('#stage-width').press('Tab');
 await page.locator('#stage-height').fill('40');await page.locator('#stage-height').press('Tab');
 await page.locator('#stage-snap').uncheck();
 await page.evaluate(()=>{
  (window as any).stackMutations=0;
  const observer=new MutationObserver(list=>(window as any).stackMutations+=list.length);
  observer.observe(document.querySelector('#stage-layer-stack')!,{attributes:true,childList:true,subtree:true});
  (window as any).stackObserver=observer;
 });
 const handle=await page.locator('#stage-move-handle').boundingBox();assert.ok(handle);
 await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);await page.mouse.down();
 await page.mouse.move(handle.x+handle.width/2+90,handle.y+handle.height/2+60,{steps:20});
 const mutations=await page.evaluate(()=>{(window as any).stackObserver.disconnect();return (window as any).stackMutations;});
 assert.equal(mutations,0,'Pointer drafts must not mutate unchanged layer stack');
 await page.mouse.up();
 await page.setViewportSize({width:800,height:600});
 const toolbarHeight=await page.locator('#preview-canvas-tools').evaluate((el:HTMLElement)=>el.getBoundingClientRect().height);
 assert.ok(toolbarHeight<110,'Compact toolbar height '+toolbarHeight);
 await page.locator('#studio-more-tools').click();
 assert.equal(await page.locator('#preview-backdrop').isVisible(),true);
 assert.equal(await page.locator('#download-stage-html').isVisible(),true);
 await page.locator('#studio-more-tools').click();
 assert.equal(await page.locator('#preview-backdrop').isHidden(),true);
 console.log('draft stack mutations:',mutations,'compact toolbar height:',toolbarHeight);

 for(const size of [{width:1440,height:1000},{width:1024,height:768},{width:390,height:844}]){
  await page.setViewportSize(size);
  const geometry=await page.evaluate(()=>({window:innerWidth,height:innerHeight,stage:document.getElementById('preview-grid')!.getBoundingClientRect().toJSON(),body:document.body.scrollWidth,toolbar:document.getElementById('preview-canvas-tools')!.getBoundingClientRect().toJSON()}));
  assert.ok(geometry.stage.width>0&&geometry.stage.height>180,JSON.stringify(geometry));
  assert.ok(geometry.body<=size.width+1,JSON.stringify(geometry));
  if(size.width<720){
   await page.locator('#show-settings').click();
   await page.locator('#inspector-test').click();assert.equal(await page.locator('#send-sample').isVisible(),true);
   await page.locator('#inspector-output').click();assert.equal(await page.locator('#inspector-copy-source').isVisible(),true);
   await page.locator('#show-preview').click();assert.equal(await page.locator('#preview-grid').isVisible(),true);
  }
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: mounted Design/Test/Output panels, keyboard navigation, sample chat, real copy/download, stage launch, preserved fields and renderer, 1440/1024/390 responsive canvas and mobile inspector');
}finally{await browser?.close();await host.close();rmSync(dir,{recursive:true,force:true});}
