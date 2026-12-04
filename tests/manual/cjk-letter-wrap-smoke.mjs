// Actual narrow browser source, real CJK fonts and line boxes, no provider accounts.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-cjk-letter-wrap',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
const samples=['你好世界欢迎来到直播间','「日本語」、きゃっと。こんにちは世界へようこそ','안녕하세요반갑습니다','hello日本語world か\u3099漢\u{E0100}👩🏽‍💻'];
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:180,height:1050}});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const evidence=[];
 for(const mode of ['fade','typewriter']){
  await page.goto(server.resolvedUrls.local[0]+'chat.html?live=0&letterEnter='+mode+'&letterEnterMs=120&enter=none&ttl=120&font=24&names=0&badges=0&padding=0&maxMessageWidth=160&uniformMessageWidth=1');
  await page.locator('#overlay-root').waitFor({state:'attached'});
  await page.evaluate(async()=>{await document.fonts.ready;});
  // Deliver through a separate channel object to the real source receiver.
  await page.evaluate(samples=>{
   const bc=new BroadcastChannel('myrqyry-overlay-kit-v1');
   samples.forEach((text,i)=>bc.postMessage({type:'message',message:{id:'cjk-'+i,timestamp:Date.now(),platform:'twitch',user:{name:'viewer'+i,badges:[]},parts:[{type:'text',text},...(i===3?[{type:'emote',emote:{id:'heart',code:'heart',url:'/assets/heart.svg',overlays:[],modifiers:[]}}]:[])]}}));
   bc.close();
  },samples);
  await page.waitForFunction(()=>document.querySelectorAll('[data-message-id^="cjk-"]').length===4,null,{timeout:5000});
  if(mode==='typewriter'){
   assert.ok(await page.locator('.overlay-typewriter-caret').count()>0);
   await page.waitForFunction(()=>!document.querySelector('.overlay-typewriter-caret')&&Array.from(document.querySelectorAll('.overlay-typewriter-step')).every(e=>e.style.display===''),null,{timeout:8000});
  }else await page.waitForTimeout(800);
  const result=await page.evaluate(samples=>samples.map((text,i)=>{
   const row=document.querySelector('[data-message-id="cjk-'+i+'"]');
   const content=row.querySelector('.overlay-message-content');
   const box=row.getBoundingClientRect();
   const groups=Array.from(content.querySelectorAll('.overlay-letter-word'));
   const glyphs=Array.from(content.querySelectorAll('.overlay-letter'));
   const bounds=glyphs.map(el=>el.getBoundingClientRect());
   const lines=new Map();
   for(const group of groups){
    const y=Math.round(group.getBoundingClientRect().top);
    lines.set(y,(lines.get(y)??'')+group.textContent);
   }
   return {text:content.textContent,lines:[...lines.values()],fits:bounds.every(r=>r.left>=box.left-1&&r.right<=box.right+1),groups:groups.map(e=>e.textContent),art:content.querySelectorAll('.overlay-emote img').length,width:box.width};
  }),samples);
  for(const [i,row] of result.entries()){
   assert.equal(row.text,samples[i]);assert.ok(row.lines.length>1,JSON.stringify(row));
   assert.ok(row.fits,JSON.stringify(row));assert.ok(row.width<=161);
   for(const line of row.lines){
    assert.ok(!/^[、。，．！？）」』】ゃゅょっ]/u.test(line),line);
    assert.ok(!/[（「『【]$/u.test(line),line);
   }
  }
  assert.ok(result[3].groups.includes('hello'));assert.ok(result[3].groups.includes('world'));
  assert.equal(result[3].art,1);
  evidence.push({mode,lineCounts:result.map(r=>r.lines.length),allGlyphsInside:true,originalText:true,emotePreserved:true});
 }
 assert.deepEqual(errors,[]);
 console.log({viewportWidth:180,maxBubbleWidth:160,evidence});
}finally{await browser?.close();await server.close();}
