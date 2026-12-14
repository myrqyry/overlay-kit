// Real Chromium: actual projected DOM artwork, not just material coefficients.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-wall-physical-materials',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1600,height:900},reducedMotion:'no-preference'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().url().startsWith(server.resolvedUrls.local[0])?r.continue():r.abort());
 await page.goto(server.resolvedUrls.local[0]+'wall.html?live=0');
 const result=await page.evaluate(async()=>{
  const {createEmoteWall}=await import('/src/views.ts');
  const fixtures=['gelatin','clay','paper'].map(material=>{
   const host=document.createElement('div');
   host.style.cssText='position:relative;display:inline-block;width:500px;height:400px;overflow:hidden';
   document.body.append(host);
   const wall=createEmoteWall(host,{motion:'custom',wallMotionPath:'straight',wallDepthDirection:'toward',wallMotionMaterial:material,wallImpact:'stick',wallRest:'adhere',wallContactMs:100,wallApproachMs:500,size:40,ttlMs:60000,
    renderArtwork(){const element=document.createElement('span');element.style.cssText='display:block;width:54px;height:100%;background:coral';return {element};}});
   wall.receive({id:material,timestamp:1,user:{name:material,badges:[]},parts:[{type:'emote',emote:{id:material,code:material,url:'/test.svg',overlays:[],modifiers:[]}}]});
   const item=host.querySelector('[data-wall-item]');
   return {host,wall,item,material,frames:[]};
  });
  const start=performance.now();
  try{
   while(performance.now()-start<3700){
    await new Promise(requestAnimationFrame);
    for(const f of fixtures){
     const r=f.item.getBoundingClientRect(),host=f.host.getBoundingClientRect();
     f.frames.push({depth:Number(f.item.style.zIndex),sx:r.width/f.item.offsetWidth,sy:r.height/f.item.offsetHeight,x:r.left-host.left,y:r.top-host.top,w:r.width,h:r.height});
    }
   }
   const output={};
   for(const f of fixtures){
    const contact=f.frames.filter(p=>p.depth===10),last=contact.at(-1);
    const ratios=contact.map(p=>p.sx/p.sy);
    output[f.material]={last,minRatio:Math.min(...ratios),maxRatio:Math.max(...ratios),bounded:f.frames.every(p=>p.x>=-.6&&p.y>=-.6&&p.x+p.w<=500.6&&p.y+p.h<=400.6)};
    f.wall.configure({motion:'still'});
    output[f.material].cleared=f.item.style.scale===''&&f.item.style.translate===''&&f.item.style.zIndex==='';
   }
   return output;
  }finally{for(const f of fixtures){f.wall.dispose();f.host.remove();}}
 });
 console.log(result);
 for(const r of Object.values(result))assert.ok(r.bounded&&r.cleared&&r.last);
 assert.ok(result.gelatin.maxRatio>1.5&&result.gelatin.minRatio<.9&&Math.abs(result.gelatin.last.sx-2.4)<.03&&Math.abs(result.gelatin.last.sy-2.4)<.03);
 assert.ok(result.clay.last.sx>2.7&&result.clay.last.sy<1.9);
 assert.ok(result.paper.last.sx<2&&result.paper.last.sy<1.7&&Math.abs(result.paper.last.sx-result.paper.last.sy)>.2);
 assert.deepEqual(errors,[]);
}finally{await browser?.close();await server.close();}
