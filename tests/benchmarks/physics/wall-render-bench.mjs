// Measure the real wall renderer and Chrome layout work, without provider traffic.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'../../..');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-wall-render-bench',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const results=[];
 for(const n of [40,150,300]){
  const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(server.resolvedUrls.local[0]+'wall.html?live=0');
  const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');
  const metric=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
  await page.evaluate(async n=>{
   const {createEmoteWall}=await import('/src/views.ts');
   const root=document.createElement('div');root.style.cssText='position:fixed;inset:0;width:1600px;height:900px;overflow:hidden';document.body.append(root);
   const art=(w,h)=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><rect width="100%" height="100%" rx="5" fill="coral"/><circle cx="12" cy="12" r="6" fill="navy"/></svg>');
   const wall=createEmoteWall(root,{motion:'collide',wallStyle:'cut-paper',wallFinish:'halo',size:48,maxActive:n,ttlMs:600000});
   for(let i=0;i<n;i++)wall.receive({id:'bench'+i,timestamp:1,user:{name:'bench',badges:[]},parts:[{type:'emote',emote:{id:'e'+i,code:'e',url:art(24+i%80,48),overlays:[],modifiers:[]}}]});
   await Promise.all([...root.querySelectorAll('img')].map(img=>img.decode()));
   window.probe={root,wall,frames:async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame);}};
   await window.probe.frames(20);
   if(root.querySelectorAll('[data-wall-item]').length!==n)throw Error('Wrong population');
  },n);
  const collect=async(fn)=>{const a=await metric(),value=await page.evaluate(fn),b=await metric();return {value,layoutCount:b.LayoutCount-a.LayoutCount,layoutMs:(b.LayoutDuration-a.LayoutDuration)*1000,styleMs:(b.RecalcStyleDuration-a.RecalcStyleDuration)*1000,scriptMs:(b.ScriptDuration-a.ScriptDuration)*1000,taskMs:(b.TaskDuration-a.TaskDuration)*1000};};
  const steady=await collect(async()=>{const times=[];let previous=await new Promise(requestAnimationFrame);for(let i=0;i<60;i++){const now=await new Promise(requestAnimationFrame);times.push(now-previous);previous=now;}times.sort((a,b)=>a-b);return {p50:times[30],p95:times[57]};});
  // Stop physics and settle before measuring the synchronous appearance edit.
  // Both paths still use the exact same wall placement code.
  await page.evaluate(async()=>{window.probe.wall.configure({motion:'still'});await window.probe.frames(5);});
  const edits=[];
  for(let i=0;i<5;i++)edits.push(await collect(async()=>{const {wall,root}=window.probe;const before=performance.now();wall.configure({size:root.querySelector('[data-wall-item]').style.height==='48px'?64:48,spawn:'edges'});void root.offsetWidth;return performance.now()-before;}));
  const resize=await collect(async()=>{window.probe.root.style.width='1100px';await window.probe.frames(5);return true;});
  await page.evaluate(()=>{window.probe.wall.dispose();window.probe.root.remove();});
  assert.deepEqual(errors,[]);results.push({n,steady,edits,resize});await page.close();
 }
 console.log(JSON.stringify({browser:browser.version(),results},null,2));
}finally{await browser?.close();await server.close();}
