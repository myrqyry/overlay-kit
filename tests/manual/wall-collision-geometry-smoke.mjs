// Browser-level read counts and containment, independent of provider traffic.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-collision-smoke',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]+'avatars.html?live=0');
 const result=await page.evaluate(async()=>{
  const {createEmoteWall}=await import('/src/views.ts');
  const root=document.createElement('div');
  root.style.cssText='position:relative;width:1100px;height:600px;overflow:hidden';
  document.body.append(root);
  const wall=createEmoteWall(root,{motion:'collide',size:32,maxActive:100,ttlMs:60000,
    renderArtwork(){const element=document.createElement('span');element.style.cssText='display:block;height:100%;width:40px;background:coral';return {element};}});
  let reads=0;
  const count=(element,key,prototype)=>{
    const getter=Object.getOwnPropertyDescriptor(prototype,key).get;
    Object.defineProperty(element,key,{configurable:true,get(){reads++;return getter.call(this);}});
  };
  count(root,'clientWidth',Element.prototype);count(root,'clientHeight',Element.prototype);
  for(let i=0;i<100;i++){
    wall.receive({id:'test'+i,timestamp:1,user:{name:'preview',badges:[]},parts:[{type:'emote',emote:{id:'e'+i,code:'e',url:'/test.svg',overlays:[],modifiers:[]}}]});
  }
  const items=[...root.querySelectorAll('[data-wall-item]')];
  for(const item of items)for(const key of ['offsetWidth','offsetHeight','offsetLeft','offsetTop'])count(item,key,HTMLElement.prototype);
  const frames=async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame);};
  const contained=()=>{const r=root.getBoundingClientRect();return items.every(item=>{const b=item.getBoundingClientRect();return b.left>=r.left-.6&&b.top>=r.top-.6&&b.right<=r.right+.6&&b.bottom<=r.bottom+.6;});};
  await frames(12);
  const initial=reads,position=items[0].style.translate;
  await frames(30);
  const steadyReads=reads-initial,moved=position!==items[0].style.translate,initialContained=contained();
  root.style.width='850px';root.style.height='500px';
  items[0].querySelector('span').style.width='90px';
  await frames(12);
  const resizeReads=reads-initial, resizedContained=contained(),resizedWidth=items[0].getBoundingClientRect().width;
  const settled=reads;await frames(30);
  const postResizeReads=reads-settled;
  wall.clear();await frames(3);
  const cleared=root.querySelectorAll('[data-wall-item]').length;
  wall.dispose();root.remove();
  return {sprites:items.length,steadyReads,moved,initialContained,resizeReads,resizedContained,resizedWidth,postResizeReads,cleared};
 });
 console.log(result);
 assert.equal(result.sprites,100);assert.equal(result.steadyReads,0);assert.ok(result.moved&&result.initialContained);
 assert.ok(result.resizeReads>0);assert.ok(result.resizedContained);assert.equal(result.resizedWidth,90);assert.equal(result.postResizeReads,0);assert.equal(result.cleared,0);assert.deepEqual(errors,[]);
}finally{await browser?.close();await server.close();}
