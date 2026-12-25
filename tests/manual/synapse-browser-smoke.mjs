// Real production Chromium pages, controlled read-only CustomEvent fixture.
// No live chat, credentials, networks or music generation.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.wasm':'application/wasm','.png':'image/png','.woff2':'font/woff2','.webp':'image/webp'};
async function serve(directory){
 const server=createServer(async(req,res)=>{
  try{
   let path=resolve(directory,'.'+decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname));
   if(!path.startsWith(directory+sep)&&path!==directory){res.writeHead(404).end();return;}
   if((await stat(path)).isDirectory())path=resolve(path,'index.html');
   res.writeHead(200,{'Content-Type':types[extname(path)]??'application/octet-stream'}).end(await readFile(path));
  }catch{res.writeHead(404).end();}
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 return {server,url:'http://127.0.0.1:'+server.address().port};
}
const overlay=await serve(resolve(root,'dist-demo'));
const hitumote=await serve(resolve(process.argv[2]??resolve(root,'../hitumote-public/dist')));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 for(const [name,url] of [['Overlay Kit',overlay.url+'/wall.html?live=0'],['Hitumote',hitumote.url+'/index.html']]){
  const page=await browser.newPage({viewport:{width:640,height:360},reducedMotion:'no-preference'});
  await page.route('**/*',r=>r.request().url().startsWith(overlay.url+'/')||r.request().url().startsWith(hitumote.url+'/')?r.continue():r.abort());
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto(url);
  await page.locator('[data-synapse-status="waiting"]').waitFor();
  if(name==='Hitumote')await page.locator('.overlay-canvas-stage canvas').waitFor();
  const result=await page.evaluate(()=>{
   const root=document.querySelector('[data-synapse-status]');
   const target=document.querySelector('.overlay-canvas-stage canvas')??root;
   const timestamp=Date.now();
   window.dispatchEvent(new CustomEvent('synapseBrowserSignalV1',{detail:{version:1,timestamp,audience:{timestamp,level:.8,participants:3},music:{timestamp,levels:[1,.5,0,0,0,0,0,0]}}}));
   return {status:root.dataset.synapseStatus,filter:getComputedStyle(target).filter,shadow:root.style.getPropertyValue('--synapse-light')};
  });
  assert.equal(result.status,'live');assert.match(result.filter,/drop-shadow/);assert.match(result.shadow,/drop-shadow/);
  await page.waitForFunction(()=>document.querySelector('[data-synapse-status]')?.dataset.synapseEffect===undefined);
  const current=await page.evaluate(()=>{const root=document.querySelector('[data-synapse-status]');return {filter:getComputedStyle(document.querySelector('.overlay-canvas-stage canvas')??root).filter,shadow:root.style.getPropertyValue('--synapse-light')};});
  assert.equal(current.filter,'none');assert.equal(current.shadow,'');
  await page.emulateMedia({reducedMotion:'reduce'});
  const reduced=await page.evaluate(()=>{const timestamp=Date.now();window.dispatchEvent(new CustomEvent('synapseBrowserSignalV1',{detail:{version:1,timestamp,audience:{timestamp,level:1,participants:3},music:null}}));return getComputedStyle(document.querySelector('.overlay-canvas-stage canvas')??document.querySelector('[data-synapse-status]')).filter;});
  assert.equal(reduced,'none');
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(name+': actual production page, bounded glow, freshness reset and reduced motion PASS');
 }
}finally{await browser?.close();await Promise.all([overlay,hitumote].map(({server})=>new Promise(ok=>server.close(ok))));}
