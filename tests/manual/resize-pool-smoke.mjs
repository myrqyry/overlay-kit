// Exercise the real browser ResizeObserver, counting live native subscriptions.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-resize-smoke',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]+'avatars.html?live=0');
 const result=await page.evaluate(async()=>{
  const {createEmoteWall,createChatFeed}=await import('/src/views.ts');
  const Native=window.ResizeObserver,records=[];
  window.ResizeObserver=class extends Native {
    constructor(callback){super(callback);this.targets=new Set();records.push(this.targets);}
    observe(target,options){this.targets.add(target);super.observe(target,options);}
    unobserve(target){this.targets.delete(target);super.unobserve(target);}
    disconnect(){this.targets.clear();super.disconnect();}
  };
  const wallRoot=document.createElement('div');
  wallRoot.style.cssText='position:relative;width:1000px;height:500px';
  document.body.append(wallRoot);
  const wall=createEmoteWall(wallRoot,{motion:'collide',maxActive:100,ttlMs:60000,renderArtwork(){const element=document.createElement('span');element.style.cssText='display:block;height:100%;width:40px;background:coral';return {element};}});
  for(let i=0;i<100;i++)wall.receive({id:'w'+i,timestamp:1,user:{name:'viewer',badges:[]},parts:[{type:'emote',emote:{id:'e'+i,code:'e',url:'/test.svg',overlays:[],modifiers:[]}}]});
  const wallObservers=records.length,wallTargets=records[0].size;
  wall.configure({motion:'float'});
  const floatTargets=records[0].size;
  wall.clear();
  const wallCleared=records[0].size;
  wall.dispose();wallRoot.remove();
  const chatRoot=document.createElement('div');chatRoot.style.cssText='width:400px;height:500px;position:relative';document.body.append(chatRoot);
  const feed=createChatFeed(chatRoot,{nameplateStyle:'floating',messageOutline:2,maxActive:50,ttlMs:60000});
  const nativeStyle=window.getComputedStyle;
  let rowStyleReads=0;
  window.getComputedStyle=(element,...args)=>{
    if(element.parentElement===chatRoot&&element.hasAttribute('data-message-id'))rowStyleReads++;
    return nativeStyle.call(window,element,...args);
  };
  for(let i=0;i<50;i++)feed.receive({id:'c'+i,timestamp:i,user:{name:'viewer'+i,badges:[]},parts:[{type:'text',text:'message '+i}]});
  const chatObservers=records.length-wallObservers,chatTargets=records[1].size;
  const frames=async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame);};
  const admissionReads=rowStyleReads;
  await frames(1);
  const firstFrameNotches=[...chatRoot.querySelectorAll('[data-message-paint-outline]')].filter(ring=>ring.style.clipPath).length;
  const firstFrameReads=rowStyleReads;
  window.getComputedStyle=nativeStyle;
  await frames(4);
  const first=chatRoot.querySelector('[data-message-id=c0]');
  const ring=first.querySelector('[data-message-paint-outline]');
  const before=ring?.style.clipPath;
  chatRoot.style.width='230px';
  first.querySelector('.overlay-message-header').style.width='160px';await frames(5);
  const after=ring?.style.clipPath;
  const oldHeaders=[...chatRoot.querySelectorAll('.overlay-message-header')];
  feed.configure({nameplateStyle:'inline'});feed.refreshAppearance();
  const inlineTargets=records[1].size;
  feed.configure({nameplateStyle:'floating'});feed.refreshAppearance();
  const restoredTargets=records[1].size,oldHeadersReleased=oldHeaders.every(h=>!records[1].has(h));
  feed.dispose();chatRoot.remove();
  window.ResizeObserver=Native;
  return {admissionReads,firstFrameReads,firstFrameNotches,wallObservers,wallTargets,floatTargets,wallCleared,chatObservers,chatTargets,inlineTargets,restoredTargets,oldHeadersReleased,remaining:records.reduce((n,t)=>n+t.size,0),before,after};
 });
 console.log(result);
 assert.equal(result.wallObservers,1);assert.equal(result.wallTargets,101);
 assert.equal(result.floatTargets,101);assert.equal(result.wallCleared,0);
 assert.equal(result.admissionReads,0);assert.equal(result.firstFrameNotches,50);
 assert.equal(result.chatObservers,1);assert.equal(result.chatTargets,101);
 assert.equal(result.inlineTargets,1);assert.equal(result.restoredTargets,101);assert.ok(result.oldHeadersReleased);
 assert.equal(result.remaining,0);assert.ok(result.before&&result.after&&result.before!==result.after);assert.deepEqual(errors,[]);
}finally{await browser?.close();await server.close();}
