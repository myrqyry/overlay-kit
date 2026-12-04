// Actual Studio avatar preview and independent source; local fixture SVGs only.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-avatar-expression',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 await context.addInitScript(()=>{
  window.avatarEvidence={draws:0,mirrored:0,labels:[],mirroredLabels:0,mirroredArt:0,artSizes:[]};
  const proto=CanvasRenderingContext2D.prototype;
  const originalScale=proto.scale,originalText=proto.fillText,originalDraw=proto.drawImage;
  const isAvatar=ctx=>ctx.canvas.dataset.avatarScene==='true';
  proto.scale=function(x,y){if(isAvatar(this)&&x<0)window.avatarEvidence.mirrored++;return originalScale.call(this,x,y);};
  proto.fillText=function(text,...args){if(isAvatar(this)){const e=window.avatarEvidence;if(e.labels.length<5000)e.labels.push(text);if(this.getTransform().a<0)e.mirroredLabels++;}return originalText.call(this,text,...args);};
  proto.drawImage=function(image,...args){if(isAvatar(this)){const e=window.avatarEvidence;e.draws++;if(this.getTransform().a<0)e.mirroredArt++;if(e.artSizes.length<20)e.artSizes.push([image.naturalWidth,image.naturalHeight,args[2],args[3]]);}return originalDraw.call(this,image,...args);};
 });
 const studio=await context.newPage(),ordinary=await context.newPage(),errors=[];
 for(const p of [studio,ordinary])p.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];
 await ordinary.goto(base+'avatars.html?live=0');
 await studio.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:false,avatars:true,events:false})));
 await studio.goto(base+'?avatarSize=80');
 await studio.locator('#edit-avatars').click();
 await studio.locator('#avatars-preview[data-preview-ready=true]').waitFor();
 await studio.evaluate(()=>{const f=document.querySelector('#avatars-preview');const u=new URL(f.src);u.searchParams.set('live','0');f.dataset.previewReady='false';f.src=u.href;});
 await studio.locator('#avatars-preview[data-preview-ready=true]').waitFor();
 const frame=studio.frameLocator('#avatars-preview');
 await studio.locator('#search-options').fill('Expressive movement');
 await studio.locator('#opt-avatarExpressive').check();
 await studio.locator('#search-options').fill('Emote thought artwork');
 await studio.locator('#opt-avatarThoughtArtwork').check();
 const url=new URL(await studio.locator('#avatars-url').evaluate(el=>el.href));
 assert.equal(url.searchParams.get('avatarExpressive'),'1');assert.equal(url.searchParams.get('avatarThoughtArtwork'),'1');
 const message=(id,user,url,code)=>({id,timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'preview:simulator',user:{id:user,username:user,name:user,badges:[]},parts:url?[{type:'emote',emote:{id:code,code,url,animated:false,overlays:[],modifiers:[]}}]:[{type:'text',text:'hi'}]});
 const send=messages=>studio.evaluate(messages=>{
  const f=document.querySelector('#avatars-preview');
  for(const message of messages)f.contentWindow.postMessage({type:'overlay-kit-simulated-chat',message},location.origin);
 },messages);
 await studio.bringToFront();
 await studio.locator('#avatars-preview').scrollIntoViewIfNeeded();
 await send([...Array.from({length:8},(_,i)=>message('walker'+i,'walker'+i)),message('art','moss','/assets/heart.svg','HeartArt'),message('bad','fox','javascript:alert(1)','FallbackCode')]);
 const canvas=frame.locator('canvas[data-avatar-scene]');
 await canvas.waitFor({state:'visible'});
 await studio.waitForFunction(()=>{const e=document.querySelector('#avatars-preview').contentWindow.avatarEvidence;return e.draws>0&&e.mirrored>0&&e.labels.includes('FallbackCode')},null,{timeout:5000}).catch(async error=>{console.log(await canvas.evaluate(c=>({e:{...window.avatarEvidence,labelCount:window.avatarEvidence.labels.length,labels:[...new Set(window.avatarEvidence.labels)]},hidden:document.hidden,rect:c.getBoundingClientRect().toJSON(),width:c.width,height:c.height,url:location.href})),errors);throw error;});
 const result=await canvas.evaluate(c=>({e:window.avatarEvidence,pixels:c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)}));
 assert.ok(result.pixels);assert.equal(result.e.mirroredLabels,0);assert.equal(result.e.mirroredArt,0);
 assert.ok(result.e.artSizes.every(([nw,nh,w,h])=>Math.abs(nw/nh-w/h)<1e-6));
 await canvas.evaluate(()=>{window.artworkDisabled=false;window.addEventListener('message',e=>{if(e.data?.type==='overlay-kit-preview-settings'&&e.data.settings?.avatarThoughtArtwork===false)window.artworkDisabled=true;});});
 await studio.locator('#opt-avatarThoughtArtwork').uncheck();
 await studio.locator('#avatars-preview').scrollIntoViewIfNeeded();
 await studio.waitForFunction(()=>document.querySelector('#avatars-preview').contentWindow.artworkDisabled===true);
 const prior=await canvas.evaluate(()=>window.avatarEvidence.draws);
 await send([message('off','moss','/assets/heart.svg','TextOnly')]);
 await studio.waitForFunction(()=>document.querySelector('#avatars-preview').contentWindow.avatarEvidence.labels.includes('TextOnly'));
 assert.equal(await canvas.evaluate(()=>window.avatarEvidence.draws),prior);
 assert.equal(await ordinary.evaluate(()=>window.avatarEvidence.draws),0);
 const moderation=await ordinary.evaluate(async()=>{
  const {createAvatarScene}=await import('/src/avatar-scene.ts');const {applyLiveEvent}=await import('/src/live-client.ts');
  const root=document.createElement('div');root.style.cssText='width:320px;height:160px';document.body.append(root);
  const scene=createAvatarScene(root,{thoughtArtwork:true,expressive:true});
  const msg={id:'thought',timestamp:1,sourceId:'twitch:garden',user:{id:'one',name:'one',badges:[]},parts:[{type:'emote',emote:{id:'heart',code:'heart',url:'/assets/heart.svg',overlays:[],modifiers:[]}}]};
  try{
   applyLiveEvent(scene,{type:'message',message:msg});applyLiveEvent(scene,{type:'delete',messageId:'thought'});
   const removed=scene.snapshot()[0].thoughtUrl===null;
   applyLiveEvent(scene,{type:'message',message:msg});
   const duplicateBlocked=scene.snapshot()[0].thought===null;
   applyLiveEvent(scene,{type:'clear',sourceId:'twitch:garden'});
   return {removed,duplicateBlocked,sourceClear:scene.snapshot().length===0};
  }finally{scene.dispose();root.remove();}
 });
 assert.deepEqual(moderation,{removed:true,duplicateBlocked:true,sourceClear:true});
 assert.deepEqual(errors,[]);
 console.log({realCanvasPixels:result.pixels,drawnArtwork:result.e.draws>0,directionalFacing:result.e.mirrored>0,labelsUnmirrored:true,artUnmirrored:true,aspectPreserved:true,unsafeUrlFallback:true,liveToggle:true,moderation,sourceIsolation:true});
}finally{await browser?.close();await server.close();}
