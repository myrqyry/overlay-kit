// Real Chromium custom host via the public API. Local canvas and sprite sheet,
// isolated body raster, independent scene, failure retirement and cleanup.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-avatar-mascots',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error',plugins:[{name:'local-mascot-host-fixture',configureServer(s){s.middlewares.use('/mascot-fixture',(_req,res)=>{res.setHeader('content-type','text/html');res.end('<!doctype html><meta charset="utf-8"><div id="a" style="width:600px;height:220px"></div><div id="b" style="width:600px;height:220px"></div>');});}}]});
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:800,height:600},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.goto(server.resolvedUrls.local[0]+'mascot-fixture');
 await page.evaluate(async()=>{
  const {registerAvatarMascot,createAvatarScene}=await import('/src/index.ts');
  const counts={created:0,disposed:0,broken:0,frames:0};window.counts=counts;
  const sheet=document.createElement('canvas');sheet.width=32;sheet.height=16;
  const c=sheet.getContext('2d');c.fillStyle='#e531d0';c.fillRect(0,0,16,16);c.fillStyle='#178cf1';c.fillRect(16,0,16,16);
  const unregister=registerAvatarMascot({id:'local-sheet',name:'Local sheet',description:'Two local pixel frames',create(){
   counts.created++;return {draw(ctx,frame){
    counts.frames++;
    // A frame selected by the host's existing species identity.
    ctx.drawImage(sheet,frame.species==='robot'?16:0,0,16,16,-16,-32,32,32);
    ctx.fillStyle=frame.color;ctx.fillRect(-4,-24,8,8);
    // Deliberately leave a transform and save on the isolated raster.
    ctx.save();ctx.translate(900,900);
   },dispose(){counts.disposed++;}};
  }});
  const unregisterBroken=registerAvatarMascot({id:'local-broken',name:'Broken fixture',description:'Intentional draw error',create(){return {draw(ctx){counts.broken++;ctx.fillStyle='#00ff01';ctx.fillRect(-100,-100,200,200);throw Error('fixture');},dispose(){counts.disposed++;}};}});
  const a=createAvatarScene(document.querySelector('#a'),{mascot:'local-sheet',viewerColors:true,roleAccessories:true,size:54,speechBubbles:true});
  const b=createAvatarScene(document.querySelector('#b'),{size:54});
  const msg={id:'one',timestamp:1,platform:'twitch',user:{name:'Fox',id:'fox',color:'#123456',roles:['broadcaster'],badges:[]},parts:[{type:'text',text:'Hello!'}]};
  a.receive(msg);b.receive(msg);window.host={a,b,unregister,unregisterBroken};
  window.actorId=a.snapshot()[0].id;
  window.pixels=(id,hex)=>{
   const c=document.querySelector('#'+id+' canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   const n=parseInt(hex.slice(1),16);let count=0;
   for(let i=0;i<d.length;i+=4)if(d[i]===n>>16&&d[i+1]===((n>>8)&255)&&d[i+2]===(n&255)&&d[i+3]===255)count++;
   return count;
  };
 });
 await page.waitForFunction(()=>window.counts.frames>=3&&window.pixels('a','#e531d0')>0);
 assert.equal(await page.evaluate(()=>window.counts.created),1);
 assert.ok(await page.evaluate(()=>window.pixels('a','#123456')>0&&window.pixels('a','#f4cb58')>0));
 assert.equal(await page.evaluate(()=>window.pixels('b','#e531d0')),0);
 await page.evaluate(()=>window.host.a.configure({species:'robot'}));
 await page.waitForFunction(()=>window.pixels('a','#178cf1')>0&&window.pixels('a','#e531d0')===0);
 assert.equal(await page.evaluate(()=>window.host.a.snapshot()[0].id===window.actorId),true);
 await page.evaluate(()=>window.host.a.configure({mascot:'local-broken'}));
 await page.waitForFunction(()=>document.querySelector('#a canvas').dataset.avatarMascot==='builtin'&&window.counts.broken===1&&window.pixels('a','#123456')>0);
 assert.equal(await page.evaluate(()=>window.counts.disposed),2);
 assert.equal(await page.evaluate(()=>window.pixels('a','#00ff01')),0);
 await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>window.counts.broken),1);
 await page.evaluate(()=>window.host.a.configure({mascot:'local-sheet'}));
 await page.waitForFunction(()=>window.counts.created===2&&window.pixels('a','#178cf1')>0);
 await page.evaluate(()=>{window.host.a.dispose();window.host.b.dispose();window.host.unregister();window.host.unregisterBroken();});
 assert.equal(await page.locator('canvas').count(),0);assert.equal(await page.evaluate(()=>window.counts.disposed),3);
 assert.deepEqual(errors,[]);
 console.log({localSheet:true,actualTintAndCrownPixels:true,isolatedTransform:true,independentScene:true,actorRetained:true,brokenRetiredOnce:true,failedRasterNotComposited:true,cleanupCount:3,noPageErrors:true});
}finally{await browser?.close();await server.close();}
