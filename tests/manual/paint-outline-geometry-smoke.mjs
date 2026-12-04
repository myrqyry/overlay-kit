import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-paint-outline-smoke',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 for(const deviceScaleFactor of [1,1.25,2]){
 const page=await browser.newPage({viewport:{width:1280,height:900},deviceScaleFactor});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]+'chat.html?live=0');
 const results=await page.evaluate(async()=>{
  const {createChatFeed}=await import('/src/views.ts');
  const results=[];
  const root=document.querySelector('#overlay-root');root.replaceChildren();
  const feed=createChatFeed(root,{enter:'none',exit:'none',ttlMs:120000,showBadges:false,showPlatformBadges:false,backgroundAlpha:100,messageBackground:'name-paint',messageOutline:2,repeatMode:'count'});
  const message={id:'paint',timestamp:Date.now(),channelName:'garden',user:{name:'Painted',username:'painted',color:'#224466',badges:[],namePaint:{id:'p',provider:'7tv',layers:[{kind:'solid',color:0xff22ccdd,opacity:1},{kind:'linear',angle:90,repeating:false,opacity:1,stops:[{at:0,color:0xffff0000},{at:1,color:0xff0000ff}]}]}},parts:[{type:'text',text:'A painted message for testing the outline alignment.'}]};
  const sample=(label)=>{
   const row=root.querySelector('[data-message-id=paint]');
   const b=row.getBoundingClientRect(),css=getComputedStyle(row);
   const rings=[...row.querySelectorAll('[data-message-paint-outline]')].map(r=>{
    const c=r.getBoundingClientRect(),s=getComputedStyle(r);
    return {delta:[c.left-b.left,c.top-b.top,c.right-b.right,c.bottom-b.bottom],border:s.borderTopWidth,padding:s.paddingTop,radius:s.borderRadius,clip:s.clipPath};
   });
   const fillNode=row.querySelector(':scope > [data-message-paint-layer], :scope > [data-message-paint-surface]');
   const fill=fillNode?.getBoundingClientRect();
   const fillStyle=fillNode&&getComputedStyle(fillNode);
   results.push({label,box:[b.width,b.height],border:css.borderWidth,radius:css.borderRadius,fill:fill&&[fill.left-b.left,fill.top-b.top,fill.right-b.right,fill.bottom-b.bottom],fillClip:fillStyle?.backgroundClip,fillRadius:fillStyle?.borderRadius,repeat:!!row.querySelector('.overlay-repeat-count'),rings});
  };
  const frames=async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)};
  feed.receive(message);await frames();sample('inline integer');
  for(const outline of [.5,1.5,3.5,8]){
   feed.configure({messageOutline:outline});feed.refreshAppearance();await frames();sample('inline '+outline);
  }
  feed.configure({nameplateStyle:'floating',messageOutline:3.5});feed.refreshAppearance();await frames();sample('floating fractional');
  feed.receive({...message,id:'repeated'});await frames();sample('floating repeat');
  feed.configure({stylePack:'phosphor'});feed.refreshAppearance();await frames();sample('phosphor');
  feed.configure({stylePack:'paper',messageOutline:4,radius:28});feed.refreshAppearance();await frames();sample('paper');
  feed.configure({showNames:false,showChannel:true});feed.refreshAppearance();await frames();sample('channel only');
  // A hot visual-only channel toggle must remove the previous notch.
  feed.configure({showChannel:false});feed.refreshAppearance();await frames();sample('channel hidden');
  feed.configure({showNames:true,showChannel:false});feed.refreshAppearance();await frames();
  feed.configure({messagePaintBlur:12});feed.refreshAppearance();await frames();sample('blur surface');
  feed.configure({messagePaintBlur:0,layout:'strip',maxMessageWidth:220});feed.refreshAppearance();await frames();sample('narrow strip');
  feed.configure({layout:'stack',maxMessageWidth:320,uniformMessageWidth:true});feed.refreshAppearance();await frames();sample('uniform width');
  feed.configure({showNames:false,showChannel:false});feed.refreshAppearance();await frames();sample('empty');
  feed.configure({messageOutline:0,stylePack:'phosphor'});feed.refreshAppearance();await frames();sample('asymmetric native border');
  feed.configure({messageOutline:3.5,stylePack:'plain',showNames:true});feed.refreshAppearance();await frames();sample('restored');

  feed.dispose();
  return results;
 });
 const aligned=delta=>delta.every(value=>Math.abs(value)<.1);
 for(const result of results){
  assert.ok(result.rings.every(ring=>aligned(ring.delta)),JSON.stringify({deviceScaleFactor,result}));
  assert.ok(aligned(result.fill),JSON.stringify({deviceScaleFactor,result}));
  assert.equal(result.fillRadius,result.radius);
  assert.equal(result.fillClip,'padding-box');
  for(const ring of result.rings){
   assert.equal(ring.radius,result.radius);
   assert.equal(parseFloat(ring.border)+parseFloat(ring.padding),parseFloat(result.border));
  }
 }
 assert.ok(results.find(r=>r.label==='floating repeat').repeat);
 assert.ok(results.find(r=>r.label==='channel only').rings.every(ring=>ring.clip!=='none'));
 assert.ok(results.find(r=>r.label==='channel hidden').rings.every(ring=>ring.clip==='none'));
 assert.ok(results.find(r=>r.label==='empty').rings.every(ring=>ring.clip==='none'));
 assert.deepEqual(errors,[]);
 console.log({deviceScaleFactor,cases:results.length,maxOutlineOffset:Math.max(...results.flatMap(r=>r.rings.flatMap(ring=>ring.delta.map(Math.abs)))),maxFillOffset:Math.max(...results.flatMap(r=>r.fill.map(Math.abs)))});
 await page.close();
 }

}finally{await browser?.close();await server.close();}
