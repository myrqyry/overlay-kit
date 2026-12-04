// Real Studio preview and independent source. Inspect actual rendered canvas pixels.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-avatar-accessories',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:1});
 const base=server.resolvedUrls.local[0],errors=[];
 const studio=await context.newPage(),ordinary=await context.newPage();
 for(const p of [studio,ordinary])p.on('pageerror',e=>errors.push(e.message));
 await ordinary.goto(base+'avatars.html?live=0');
 await studio.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:false,avatars:true,events:false})));
 await studio.goto(base+'?avatarSize=80&avatarsMax=24');
 await studio.locator('#edit-avatars').click();
 await studio.locator('#avatars-preview[data-preview-ready=true]').waitFor();
 await studio.bringToFront();
 const frame=studio.frameLocator('#avatars-preview'),canvas=frame.locator('canvas[data-avatar-scene]');
 await studio.locator('#search-options').fill('Role accessories');await studio.locator('#opt-avatarRoleAccessories').check();
 await studio.locator('#search-options').fill('Viewer chat colors');await studio.locator('#opt-avatarViewerColors').check();
 const url=new URL(await studio.locator('#avatars-url').evaluate(e=>e.href));
 assert.equal(url.searchParams.get('avatarRoleAccessories'),'1');assert.equal(url.searchParams.get('avatarViewerColors'),'1');
 const msg=(id,name,roles,color,badges=[])=>({id,timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'preview:simulator',user:{id:name,name,username:name,roles,color,badges},parts:[{type:'text',text:'hi'}]});
 const send=messages=>studio.evaluate(messages=>{
  const f=document.querySelector('#avatars-preview');for(const message of messages)f.contentWindow.postMessage({type:'overlay-kit-simulated-chat',message},location.origin);
 },messages);
 await studio.locator('#avatars-preview').scrollIntoViewIfNeeded();
 await send([msg('a','owner',['broadcaster'],'#123456'),msg('b','mod',['moderator'],'#234567'),msg('c','vip',['vip'],'#345678'),msg('d','sub',['subscriber'],'#456789'),msg('e','cosmetic',[],'#56789a',[{id:'broadcaster',provider:'7tv',name:'Broadcaster'}])]);
 const colors=['#f4cb58','#82bce0','#df94f2','#6fd2aa','#123456','#234567','#345678','#456789','#56789a'];
 const pixels=async()=>canvas.evaluate((c,colors)=>{
   const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   const found={};for(const hex of colors){const n=parseInt(hex.slice(1),16);found[hex]=0;for(let i=0;i<data.length;i+=4)if(data[i]===(n>>16)&&data[i+1]===((n>>8)&255)&&data[i+2]===(n&255)&&data[i+3]===255)found[hex]++;}
   return found;
 },colors);
 await studio.waitForFunction(colors=>{
   const c=document.querySelector('#avatars-preview').contentDocument.querySelector('canvas[data-avatar-scene]');
   const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data,seen=new Set();
   for(let i=0;i<data.length;i+=4)if(data[i+3]===255)seen.add((data[i]<<16)|(data[i+1]<<8)|data[i+2]);
   return colors.every(h=>seen.has(parseInt(h.slice(1),16)));
 },colors,{timeout:8000});
 const enabled=await pixels();assert.ok(Object.values(enabled).every(n=>n>0));
 await send([msg('f','owner',[],'#123456')]);
 await studio.waitForFunction(()=>{
   const c=document.querySelector('#avatars-preview').contentDocument.querySelector('canvas[data-avatar-scene]'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   for(let i=0;i<d.length;i+=4)if(d[i]===244&&d[i+1]===203&&d[i+2]===88&&d[i+3]===255)return false;return true;
 },null,{timeout:5000});
 assert.equal((await pixels())['#f4cb58'],0);
 await studio.locator('#search-options').fill('Role accessories');await studio.locator('#opt-avatarRoleAccessories').uncheck();
 await studio.locator('#search-options').fill('Viewer chat colors');await studio.locator('#opt-avatarViewerColors').uncheck();
 await studio.locator('#avatars-preview').scrollIntoViewIfNeeded();
 await studio.waitForFunction(colors=>{
   const c=document.querySelector('#avatars-preview').contentDocument.querySelector('canvas[data-avatar-scene]'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,targets=new Set(colors.map(h=>parseInt(h.slice(1),16)));
   let visible=false;for(let i=0;i<d.length;i+=4)if(d[i+3]===255){visible=true;if(targets.has((d[i]<<16)|(d[i+1]<<8)|d[i+2]))return false;}return visible;
 },colors,{timeout:5000});
 const disabled=await pixels();assert.ok(Object.values(disabled).every(n=>n===0));
 assert.ok(await ordinary.locator('canvas[data-avatar-scene]').evaluate(c=>!c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)));
 assert.deepEqual(errors,[]);
 console.log({actualPixelCounts:enabled,roleRemoval:true,liveDisableRestoresPalette:true,sourceIsolation:true,urlRoundTrip:true,noPageErrors:true});
}finally{await browser?.close();await server.close();}
