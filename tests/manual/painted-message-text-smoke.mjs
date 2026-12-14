import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-painted-message-text',server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try{
 await server.listen();const base=server.resolvedUrls.local[0];
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:800,height:600},deviceScaleFactor:1});
 await page.route('**/*',r=>r.request().url().startsWith(base)||r.request().url().startsWith('data:')?r.continue():r.abort());
 await page.goto(base+'chat.html?live=0');
 await page.evaluate(async()=>{
  const {createChatMessageElement}=await import('/src/renderers.ts');
  document.body.replaceChildren();document.body.style.cssText='background:#26303a;margin:0;padding:20px;display:grid;gap:20px;align-content:start';
  const paint={id:'bright',provider:'7tv',gradients:[{function:'LINEAR_GRADIENT',angle:90,stops:[{at:0,color:0xff9dffad},{at:1,color:0xff55dcff}]}]};
  const appearance={textColorSource:'name-paint',fontSize:28,fontFamily:'system',showNames:false,showBadges:false,showPlatformBadges:false,showTimestamp:false,backgroundAlpha:100,themeBackground:'#26303a',enter:'none',exit:'none',radius:0};
  const render=(id,namePaint,shadow,stroke)=>{const row=createChatMessageElement({id,timestamp:Date.now(),user:{name:'Paint',color:'#55dcff',badges:[],namePaint},parts:[{type:'text',text:'Cat — painted lettering'}]},{...appearance,shadow,stroke});row.style.cssText+=';width:700px;box-shadow:none';document.body.append(row);};
  render('painted',paint,'strong',2);
  render('reference',paint,'none',0);
  render('ordinary',undefined,'strong',2);
 });
 const content=id=>page.locator('[data-message-id="'+id+'"] .overlay-message-content');
 const style=locator=>locator.evaluate(e=>({shadow:getComputedStyle(e).textShadow,stroke:getComputedStyle(e).webkitTextStrokeWidth,clip:getComputedStyle(e).backgroundClip}));
 const painted=await style(content('painted')),reference=await style(content('reference')),ordinary=await style(content('ordinary'));
 // Compare at the same subpixel position, avoiding different line baselines.
 const a=await content('painted').screenshot({animations:'disabled'});
 await content('painted').evaluate(e=>{const row=e.closest('.overlay-chat-message');row.style.textShadow='none';row.style.webkitTextStrokeWidth='0px';});
 const b=await content('painted').screenshot({animations:'disabled'});
 console.log({painted,reference,ordinary,identical:a.equals(b)});
 assert.equal(painted.shadow,'none');assert.equal(painted.stroke,'0px');assert.equal(painted.clip,'text');
 assert.ok(a.equals(b),'painted letters must match the same gradient without shadow/stroke');
 assert.notEqual(ordinary.shadow,'none');assert.equal(ordinary.stroke,'4px');
 console.log('PASS: actual painted glyph pixels match unshadowed reference, ordinary lettering retains configured shadow and stroke');
}finally{await browser?.close();await server.close();}
