// Real Chromium DOM rendering, with no live credentials or upstream connections.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-override-grapheme',server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:800,height:600}});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const url=server.resolvedUrls.local[0]+'override-grapheme-fixture.html';
 await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));
 await page.goto(url);
 const result=await page.evaluate(async()=>{
  const Native=Intl.Segmenter;
  let allocations=0;
  Intl.Segmenter=class extends Native{constructor(...args){super(...args);allocations++;}};
  const {createEventOverlay}=await import('/src/events.ts');
  const {splitEmojiText}=await import('/src/emoji-service.ts');
  const {decorateChatLetters}=await import('/src/letter-motion.ts');
  const root=document.createElement('div');document.body.append(root);
  const overlay=createEventOverlay(root,{audioEnabled:false,overrides:[
   {kind:'subscription',settings:{motion:'pop',style:'paper'}},
   {kind:'subscription',tier:'3',settings:{accent:'rose'}},
  ]});
  try{
   overlay.receive({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'test'},event:{type:'subscription',tier:'3000',id:'tier3',occurredAtMs:1,receivedAtMs:1}});
   const surface=root.querySelector('.overlay-events');
   const card=surface.querySelector('.overlay-event-alert');
   const segments=splitEmojiText('A 👩🏽‍💻 🇺🇸');
   splitEmojiText('1️⃣');
   const text=document.createElement('div');
   text.append(document.createTextNode('e\u0301'),document.createTextNode('👩🏽‍💻'));
   const glyphs=decorateChatLetters(text);
   return {motion:surface.dataset.motion,style:surface.dataset.style,accent:surface.dataset.accent,visible:card.getBoundingClientRect().height>0,segments,glyphs,text:text.textContent,allocations};
  }finally{overlay.dispose();Intl.Segmenter=Native;}
 });
 assert.equal(result.motion,'pop');assert.equal(result.style,'paper');assert.equal(result.accent,'rose');assert.equal(result.visible,true);
 assert.deepEqual(result.segments,[{type:'text',text:'A '},{type:'emoji',text:'👩🏽‍💻'},{type:'text',text:' '},{type:'emoji',text:'🇺🇸'}]);
 assert.equal(result.glyphs,2);assert.equal(result.text,'e\u0301👩🏽‍💻');assert.equal(result.allocations,1);
 assert.deepEqual(errors,[]);
 console.log(result);
}finally{await browser?.close();await server.close();}
