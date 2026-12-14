// Actual layered emote renderer, with local artwork on light and dark surfaces.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-emote-material-gallery',server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try{
 await server.listen();
 const base=server.resolvedUrls.local[0];
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1080,height:750},deviceScaleFactor:1,reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().url().startsWith(base)||r.request().url().startsWith('data:')?r.continue():r.abort());
 await page.goto(base+'wall.html?live=0');
 await page.evaluate(async()=>{
  const {createEmoteWall}=await import('/src/views.ts');
  document.body.replaceChildren();document.body.style.cssText='background:#1b2028;color:#eaeef4;margin:0;padding:20px;box-sizing:border-box;display:grid;grid-template-columns:repeat(2,1fr);gap:8px;align-content:start;height:auto;overflow:auto;font:600 15px system-ui';
  for(const style of ['original','cut-paper','ink-wash','holo-foil','boiling-ink']){
   for(const light of [false,true]){
    const host=document.createElement('section');
    host.style.cssText='position:relative;height:130px;overflow:hidden;border-radius:8px;background:'+(light?'#e1dbce':'#2a3442')+';color:'+(light?'#292b30':'#eaeef4');
    document.body.append(host);
    const label=document.createElement('span');label.textContent=style;label.style.cssText='position:absolute;left:10px;top:8px;z-index:100';host.append(label);
    const wall=createEmoteWall(host,{wallStyle:style,motion:'still',size:76,ttlMs:60000,maxActive:4});
    for(const [i,art] of ['smile','heart','smile'].entries()){
     wall.receive({id:style+'-'+i,timestamp:Date.now(),user:{name:'Viewer',badges:[]},parts:[{type:'emote',emote:{id:art+i,code:art,url:'/assets/'+art+'.svg',overlays:i===2?[{code:'hat',url:'/assets/hat.svg'}]:[],modifiers:[]}}]});
    }

   }
  }
  await Promise.all(Array.from(document.querySelectorAll('img')).map(i=>i.decode()));
  for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);
  for(const host of document.querySelectorAll('section[data-wall-style]')){
   for(const [i,el] of Array.from(host.querySelectorAll('[data-wall-item]')).entries()){el.style.left=(120+i*115)+'px';el.style.top='45px';}
  }
 });
 const evidence=await page.evaluate(()=>Array.from(document.querySelectorAll('section[data-wall-style]')).map(host=>({style:host.dataset.wallStyle,art:host.querySelectorAll('.overlay-emote').length,filter:getComputedStyle(host.querySelector('.overlay-emote')).filter})));
 assert.equal(evidence.length,10);assert.ok(evidence.every(x=>x.art===3));
 assert.ok(evidence.filter(x=>x.style!=='original').every(x=>x.filter!=='none'));
 assert.deepEqual(errors,[]);
 await page.screenshot({path:process.env.GALLERY_PATH??'/tmp/overlay-emote-material-gallery.png',fullPage:true});
 console.log(JSON.stringify(evidence));
}finally{await browser?.close();await server.close();}
