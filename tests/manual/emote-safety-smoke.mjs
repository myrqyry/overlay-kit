// Real source pages with local, harmless artwork and synthetic metadata.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-emote-safety',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1280,height:720}});
 await context.addInitScript(()=>{
  window.thoughtLabels=[];
  const original=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(text,...args){if(window.thoughtLabels.length<2000)window.thoughtLabels.push(text);return original.call(this,text,...args);};
 });
 const errors=[];
 const base=server.resolvedUrls.local[0];
 const pages={};
 for(const [key,path] of Object.entries({
  chat:'chat.html?live=0&chatEmoteSafety=flagged&ttl=120&enter=none',
  strict:'chat.html?live=0&chatEmoteSafety=static-only&ttl=120&enter=none',
  wall:'wall.html?live=0&wallEmoteSafety=static-only&wallTtl=120&motion=still&chorus=1',
  avatars:'avatars.html?live=0&avatarEmoteSafety=flagged',
  off:'chat.html?live=0&ttl=120&enter=none',
 })){
  const page=await context.newPage();pages[key]=page;page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+path);await page.locator('#overlay-root').waitFor({state:'attached'});
 }
 const publisher=await context.newPage();await publisher.goto(base+'chat.html?live=0');
 const art=(id,extra={})=>({type:'emote',emote:{id,code:id,url:'/assets/smile.svg',animated:false,overlays:[],modifiers:[],...extra}});
 const flagged=art('flagged',{content:{epilepsy:true}}),safe=art('safe');
 const composite=art('layered',{overlays:[{code:'hidden-layer',url:'/assets/hat.svg',content:{sexual:true},animated:false}]});
 const animated=art('animated',{animated:true}),unknown=art('unknown',{animated:undefined});
 const modified=art('motion',{modifiers:[{code:'shake',flags:8192}]});
 const msg=(id,parts,user=id)=>({id,timestamp:Date.now(),platform:'twitch',channelName:'garden',user:{id:user,username:user,name:user,badges:[]},parts});
 const publish=messages=>publisher.evaluate(messages=>{
  const channel=new BroadcastChannel('myrqyry-overlay-kit-v1');
  for(const message of messages)channel.postMessage({type:'message',message});
  channel.close();
 },messages);
 await publish([msg('mixed',[flagged,safe,composite,animated,unknown,modified,{...animated,bits:100},{type:'media',text:'gif',mediaType:'gif',url:'/assets/heart.svg'}])]);
 for(const page of [pages.chat,pages.strict,pages.off])await page.locator('[data-message-id=mixed]').waitFor();
 await pages.wall.locator('[data-wall-item]').first().waitFor();
 await pages.avatars.waitForFunction(()=>window.thoughtLabels.includes('safe'));
 const codes=page=>page.locator('[data-message-id=mixed] .overlay-emote').evaluateAll(nodes=>nodes.map(node=>node.dataset.code));
 assert.deepEqual(await codes(pages.chat),['safe','animated','unknown','motion','animated']);
 assert.deepEqual(await codes(pages.strict),['safe']);
 assert.deepEqual(await codes(pages.off),['flagged','safe','layered','animated','unknown','motion','animated']);
 assert.ok((await pages.strict.locator('[data-message-id=mixed]').textContent()).includes('[100 bits]'));
 assert.equal(await pages.strict.locator('[data-media-type]').count(),0);
 assert.equal(await pages.wall.locator('[data-wall-item]').count(),1);
 assert.equal(await pages.avatars.evaluate(()=>window.thoughtLabels.includes('flagged')),false);
 await publish([msg('flag-a',[flagged]),msg('flag-b',[flagged]),msg('flag-c',[flagged])]);
 await pages.off.locator('[data-message-id=flag-c]').waitFor();
 await pages.strict.locator('[data-message-id=flag-c]').waitFor();
 assert.equal(await pages.wall.locator('[data-wall-item]').count(),1);
 // Actual preview iframe settings path: a stricter mode removes old artwork immediately.
 const parent=await context.newPage();await parent.goto(base+'chat.html?live=0');
 await parent.evaluate(url=>new Promise(resolve=>{const iframe=document.createElement('iframe');iframe.id='test-preview';iframe.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0';iframe.onload=resolve;iframe.src=url;document.body.append(iframe);}),base+'chat.html?preview=1&live=0&ttl=120&enter=none');
 const frame=parent.frameLocator('#test-preview');await frame.locator('#overlay-root').waitFor({state:'attached'});
 const simulate=message=>parent.evaluate(message=>document.querySelector('#test-preview').contentWindow.postMessage({type:'overlay-kit-simulated-chat',message:{...message,sourceId:'preview:simulator'}},location.origin),message);
 await simulate(msg('old-art',[flagged]));await frame.locator('[data-message-id=old-art] [data-code=flagged]').waitFor({state:'attached'});
 await parent.evaluate(()=>document.querySelector('#test-preview').contentWindow.postMessage({type:'overlay-kit-preview-settings',settings:{chatEmoteSafety:'flagged',ttl:120,enter:'none'}},location.origin));
 await frame.locator('[data-message-id=old-art]').waitFor({state:'detached'});
 await simulate(msg('new-art',[flagged,safe]));await publish([msg('new-art',[flagged,safe])]);
 await frame.locator('[data-message-id=new-art] [data-code=safe]').waitFor({state:'attached'});
 assert.equal(await frame.locator('[data-message-id=new-art] [data-code=flagged]').count(),0);
 await pages.off.locator('[data-message-id=new-art] [data-code=flagged]').waitFor();
 assert.equal(await pages.off.locator('[data-message-id=new-art] [data-code=flagged]').count(),1);
 assert.deepEqual(errors,[]);
 console.log({taggedFilter:true,knownStatic:true,defaultUnchanged:true,paidBitsPreserved:true,wallChorusExcluded:true,avatarThoughtFiltered:true,hotChangeClearsOldArt:true,independentSources:true});
}finally{await browser?.close();await server.close();}
