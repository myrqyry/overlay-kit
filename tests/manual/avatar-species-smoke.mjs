// Actual Studio source, one viewer, six hot-swapped species; inspect real pixels.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-avatar-species',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:1});
 await context.addInitScript(()=>{
  // Record the actual body fill calls for the fixture tint; keep native drawing.
  const proto=CanvasRenderingContext2D.prototype,originalFill=proto.fillRect,originalClear=proto.clearRect;
  window.speciesRects=[];
  proto.clearRect=function(...args){if(this.canvas.dataset.avatarScene==='true')window.speciesRects=[];return originalClear.apply(this,args);};
  proto.fillRect=function(...args){if(this.canvas.dataset.avatarScene==='true'&&this.fillStyle==='#123456')window.speciesRects.push(args);return originalFill.apply(this,args);};
 });
 const base=server.resolvedUrls.local[0],errors=[];
 const studio=await context.newPage(),ordinary=await context.newPage();
 for(const p of [studio,ordinary])p.on('pageerror',e=>errors.push(e.message));
 await ordinary.goto(base+'avatars.html?live=0');
 await studio.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:false,avatars:true,events:false})));
 await studio.goto(base+'?avatarSize=80&avatarViewerColors=1&avatarRoleAccessories=1');
 await studio.locator('#edit-avatars').click();await studio.locator('#avatars-preview[data-preview-ready=true]').waitFor();
 await studio.bringToFront();await studio.locator('#avatars-preview').scrollIntoViewIfNeeded();
 await studio.evaluate(()=>{
  const f=document.querySelector('#avatars-preview');f.contentWindow.postMessage({type:'overlay-kit-simulated-chat',message:{id:'species-one',timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'preview:simulator',user:{id:'species-one',name:'Fox',username:'fox',roles:['broadcaster'],color:'#123456',badges:[]},parts:[{type:'text',text:'hi'}]}},location.origin);
 });
 const canvas=studio.frameLocator('#avatars-preview').locator('canvas[data-avatar-scene]');
 await studio.locator('#search-options').fill('Creature species');
 const control=studio.locator('#opt-avatarSpecies');
 assert.equal(await control.inputValue(),'bunny');
 const samples=[];
 let previous='';
 for(const kind of ['bunny','cat','frog','ghost','slime','robot']){
  await control.selectOption(kind);
  await studio.locator('#avatars-preview').scrollIntoViewIfNeeded();
  // Distinct body rectangles; exclude animated hand/feet from signature.
  await studio.waitForFunction(previous=>{
    const w=document.querySelector('#avatars-preview').contentWindow;
    const sig=JSON.stringify(w.speciesRects.filter(r=>r[1]<-24));
    return sig!=='[]'&&sig!==previous;
  },previous,{timeout:5000});
  const result=await canvas.evaluate(c=>{
   const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   let tint=0,crown=0;
   for(let i=0;i<d.length;i+=4)if(d[i+3]===255){if(d[i]===18&&d[i+1]===52&&d[i+2]===86)tint++;if(d[i]===244&&d[i+1]===203&&d[i+2]===88)crown++;}
   return {signature:JSON.stringify(window.speciesRects.filter(r=>r[1]<-24)),tint,crown};
  });
  assert.ok(result.tint>0&&result.crown>0,kind+JSON.stringify(result));
  previous=result.signature;samples.push({kind,...result});
 }
 assert.equal(new Set(samples.map(s=>s.signature)).size,6);
 assert.equal(new URL(await studio.locator('#avatars-url').evaluate(e=>e.href)).searchParams.get('avatarSpecies'),'robot');
 await control.selectOption('mixed');
 assert.equal(new URL(await studio.locator('#avatars-url').evaluate(e=>e.href)).searchParams.get('avatarSpecies'),'mixed');
 assert.ok(await ordinary.locator('canvas[data-avatar-scene]').evaluate(c=>!c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)));
 assert.deepEqual(errors,[]);
 console.log({sixShapes:samples.map(({kind,tint,crown})=>({kind,tint,crown})),urlRoundTrip:true,sourceIsolation:true});
}finally{await browser?.close();await server.close();}
