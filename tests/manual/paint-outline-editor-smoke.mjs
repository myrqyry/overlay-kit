// Actual editor iframe: live outline slider and rendered pixel continuity.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-paint-outline-editor',server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]+'?messageBg=name-paint&background=100&messageOutline=3.5&radius=24&names=0&badges=0&platformBadges=0&maxMessageWidth=320&uniformMessageWidth=1&enter=none&ttl=120');
 await page.locator('#edit-chat').click();
 await page.locator('#chat-preview[data-preview-ready=true]').waitFor();
 await page.evaluate(()=>{
  const channel=new BroadcastChannel('myrqyry-overlay-kit-v1');
  channel.postMessage({type:'message',message:{id:'outline-pixel',timestamp:Date.now(),platform:'twitch',user:{name:'Painted',color:'#224466',badges:[],namePaint:{id:'p',provider:'7tv',layers:[{kind:'linear',angle:90,repeating:false,opacity:1,stops:[{at:0,color:0xffff0000},{at:1,color:0xff0000ff}]}]}},parts:[{type:'text',text:'Hi'}]}});
  channel.close();
 });
 const row=page.frameLocator('#chat-preview').locator('[data-message-id=outline-pixel]');
 await row.waitFor();
 await row.evaluate(el=>window.outlineProbe={row:el,content:el.querySelector('.overlay-message-content')});
 await page.locator('#search-options').fill('Message outline');
 const slider=page.locator('#opt-messageOutline');
 const samples=[];
 for(const value of [3.5,7.5,.5,4]){
  await slider.evaluate((el,value)=>{el.value=String(value);el.dispatchEvent(new Event('change',{bubbles:true}));},value);
  await page.waitForFunction(value=>document.querySelector('#chat-preview').contentDocument.querySelector('[data-message-id=outline-pixel]')?.style.borderWidth===value+'px',value);
  const actual=await row.evaluate(el=>{
   const rect=el.getBoundingClientRect(),ring=el.querySelector('[data-message-paint-outline]'),fill=el.querySelector('[data-message-paint-layer]');
   const delta=other=>{const r=other.getBoundingClientRect();return [r.left-rect.left,r.top-rect.top,r.right-rect.right,r.bottom-rect.bottom];};
   return {border:parseFloat(getComputedStyle(el).borderTopWidth),ring:delta(ring),fill:delta(fill),sameNodes:window.outlineProbe.row===el&&window.outlineProbe.content===el.querySelector('.overlay-message-content')};
  });
  assert.ok(actual.ring.every(d=>Math.abs(d)<.1)&&actual.fill.every(d=>Math.abs(d)<.1)&&actual.sameNodes);
  // Compare the actual horizontal gradient at a top stroke pixel and the
  // adjacent inner fill, far away from letters and rounded corners.
  if(actual.border>=3){
   const png=await row.screenshot({animations:'disabled',scale:'css'});
   const result=spawnSync('python3',['-c','import sys,io,json; from PIL import Image; im=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGB"); x=int(im.width*.7); b=int(sys.argv[1]); p=im.getpixel((x,1)); q=im.getpixel((x,b+2)); print(json.dumps({"outline":p,"fill":q,"difference":max(abs(a-b) for a,b in zip(p,q))}))',String(actual.border)],{input:png});
   assert.equal(result.status,0,result.stderr.toString());
   const pixel=JSON.parse(result.stdout.toString());assert.ok(pixel.difference<=5,JSON.stringify(pixel));samples.push({value,border:actual.border,...pixel});
  }
 }
 assert.deepEqual(errors,[]);
 console.log({sameNodes:true,aligned:true,pixelSamples:samples});
}finally{await browser?.close();await server.close();}
