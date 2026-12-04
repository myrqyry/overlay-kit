// Actual source documents + Studio controls. Check transparent output, not just CSS.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-broadcast-safe',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
const checkPixels=(png,bounds)=>JSON.parse(execFileSync('python3',['-c',`from PIL import Image
import sys,io,json
a=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGBA").getchannel("A")
l,t,r,b=map(int,sys.argv[1:])
w,h=a.size
outside=[a.crop(rect).getextrema()[1] for rect in [(0,0,w,t),(0,b,w,h),(0,t,l,b),(r,t,w,b)] if rect[2]>rect[0] and rect[3]>rect[1]]
print(json.dumps({"outsideAlpha":max(outside,default=0),"insideVisible":a.crop((l,t,r,b)).getextrema()[1]>0}))`,...bounds.map(String)],{input:png,encoding:'utf8'}));
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:600,height:400},deviceScaleFactor:1});
 const base=server.resolvedUrls.local[0],errors=[];
 const newPage=async(url)=>{const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(url);return p;};
 const studio=await context.newPage();studio.on('pageerror',e=>errors.push(e.message));
 await studio.setViewportSize({width:1440,height:1000});
 await studio.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:true,chat:false,avatars:false,events:false})));
 await studio.goto(base);await studio.locator('#edit-wall').click();
 await studio.locator('#wall-preview[data-preview-ready=true]').waitFor();
 await studio.locator('#search-options').fill('Broadcast safe area');
 await studio.locator('#opt-wallBroadcastSafe').selectOption('title');
 await studio.locator('#search-options').fill('Extra bottom clearance');
 await studio.locator('#opt-wallBottomClearance').evaluate(el=>{el.value='15';el.dispatchEvent(new Event('change',{bubbles:true}));});
 const wallURL=new URL(await studio.locator('#wall-url').evaluate(e=>e.href));
 assert.equal(wallURL.searchParams.get('wallBroadcastSafe'),'title');
 assert.equal(wallURL.searchParams.get('wallBottomClearance'),'15');
 await studio.waitForFunction(()=>document.querySelector('#wall-preview').contentDocument?.body.style.getPropertyValue('--broadcast-safe-bottom')==='25%');
 wallURL.searchParams.set('live','0');wallURL.searchParams.set('motion','collide');wallURL.searchParams.set('wallTtl','120');
 wallURL.searchParams.set('wallSafeZone','1');
 const wall=await newPage(wallURL.href);
 const chat=await newPage(base+'chat.html?live=0&chatBroadcastSafe=title&chatBottomClearance=15&enter=none&ttl=120');
 const avatar=await newPage(base+'avatars.html?live=0&avatarBroadcastSafe=title&avatarBottomClearance=15');
 const eventHost=await newPage(base+'chat.html?live=0');
 await eventHost.evaluate(async()=>{
  const iframe=document.createElement('iframe');iframe.id='events';iframe.style.cssText='position:fixed;inset:0;width:600px;height:400px;border:0';
  await new Promise(r=>{iframe.onload=r;iframe.src='events.html?live=0&preview=1&eventBroadcastSafe=title&eventBottomClearance=15&eventPosition=bottom&eventMotion=none&eventDuration=30';document.body.append(iframe);});
  const {sampleSocialSignal}=await import('/demo/sample-events.ts');
  iframe.contentWindow.postMessage({type:'overlay-kit-event-preview',signal:sampleSocialSignal(3,'raid'),replace:true},location.origin);
 });
 const eventFrame=eventHost.frameLocator('#events');
 await eventFrame.locator('.overlay-event-alert').waitFor();
 await chat.evaluate(()=>{
  const bc=new BroadcastChannel('myrqyry-overlay-kit-v1');
  for(let i=0;i<8;i++)bc.postMessage({type:'message',message:{id:'safe'+i,timestamp:Date.now(),platform:'twitch',user:{name:'viewer'+i,badges:[]},parts:[{type:'text',text:'hello there'},{type:'emote',emote:{id:'heart',code:'heart',url:'/assets/heart.svg',overlays:[],modifiers:[]}}]}});
  bc.close();
 });
 await chat.locator('[data-message-id]').first().waitFor();
 await wall.locator('[data-wall-item]').first().waitFor();
 const rect=(loc)=>loc.evaluate(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]});
 const expected=[60,40,480,260];
 for(const p of [wall,chat,avatar])assert.deepEqual(await rect(p.locator('#overlay-root')),expected);
 assert.deepEqual(await rect(eventFrame.locator('#overlay-root')),expected);
 await avatar.bringToFront();
 await avatar.waitForFunction(()=>{const c=document.querySelector('#overlay-root canvas');return c&&c.width===480&&c.height===260&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((n,i)=>i%4===3&&n>0);});
 for(const [name,p] of [['wall',wall],['chat',chat],['avatars',avatar],['events',eventHost]]){
  await p.bringToFront();await p.waitForTimeout(150);
  if(name==='events'){
   // Screenshot the iframe alone, so the unrelated parent chat cannot contribute pixels.
   await eventHost.evaluate(()=>document.querySelector('#overlay-root').style.display='none');
  }
  const result=checkPixels(await p.screenshot({omitBackground:true}),[60,40,540,300]);
  assert.equal(result.outsideAlpha,0,name+JSON.stringify(result));assert.ok(result.insideVisible,name);
 }
 assert.ok((await wall.locator('#overlay-root').evaluate(e=>e.style.clipPath)).includes('evenodd'));
 await wall.setViewportSize({width:800,height:600});
 assert.deepEqual(await rect(wall.locator('#overlay-root')),[80,60,640,390]);
 await wall.waitForTimeout(150);
 assert.equal(checkPixels(await wall.screenshot({omitBackground:true}),[80,60,720,450]).outsideAlpha,0);
 await studio.bringToFront();
 await studio.locator('#search-options').fill('Broadcast safe area');
 await studio.locator('#opt-wallBroadcastSafe').selectOption('off');
 await studio.locator('#search-options').fill('Extra bottom clearance');
 await studio.locator('#opt-wallBottomClearance').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await studio.waitForFunction(()=>!document.querySelector('#wall-preview').contentDocument?.body.dataset.broadcastSafe);
 assert.equal(await wall.locator('body').getAttribute('data-broadcast-safe'),'true');
 assert.deepEqual(errors,[]);
 console.log({fourSources:true,protectedPixelsTransparent:true,resize:true,wallExclusionComposition:true,studioLiveUpdate:true,sourceIsolation:true});
}finally{await browser?.close();await server.close();}
