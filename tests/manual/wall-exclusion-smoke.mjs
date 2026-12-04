// Real Studio controls + emitted browser-source URL + screenshot alpha validation.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-wall-exclusion',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
const pixels=(png,x,y,w,h)=>JSON.parse(execFileSync('python3',['-c',`from PIL import Image
import sys,io,json
a=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGBA").getchannel("A")
x,y,w,h=map(int,sys.argv[1:])
inside=a.crop((x+2,y+2,x+w-2,y+h-2))
print(json.dumps({"insideMaxAlpha":inside.getextrema()[1],"nonzero":a.histogram()[0]<a.width*a.height}))`,String(x),String(y),String(w),String(h)],{input:png,encoding:'utf8'}));
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:1});
 const studio=await context.newPage(),source=await context.newPage(),errors=[];
 for(const p of [studio,source])p.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];
 await studio.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:true,chat:false,avatars:false,events:false})));
 await studio.goto(base+'?wallTtl=120&wallMax=40&wallSize=48&motion=collide&wallSpeed=4');
 await studio.locator('#edit-wall').click();
 await studio.locator('#wall-preview[data-preview-ready=true]').waitFor();
 await studio.locator('#search-options').fill('Reserve camera');
 await studio.locator('#opt-wallSafeZone').check();
 await studio.locator('#search-options').fill('Reserved region');
 for(const [key,value] of Object.entries({wallSafeX:30,wallSafeY:20,wallSafeWidth:40,wallSafeHeight:60})){
  await studio.locator('#opt-'+key).evaluate((el,value)=>{el.value=String(value);el.dispatchEvent(new Event('change',{bubbles:true}));},value);
 }
 const url=new URL(await studio.locator('#wall-url').evaluate(el=>el.href));
 assert.equal(url.searchParams.get('wallSafeZone'),'1');
 assert.equal(url.searchParams.get('wallSafeX'),'30');assert.equal(url.searchParams.get('wallSafeWidth'),'40');
 await studio.waitForFunction(()=>document.querySelector('#wall-preview').contentDocument?.querySelector('#overlay-root')?.style.clipPath.includes('evenodd'));
 await source.setViewportSize({width:600,height:400});
 const results=[];
 for(const [motion,field] of [['collide','none'],['orbit','none'],['still','constellation'],['still','recursion']]){
  url.searchParams.set('live','0');url.searchParams.set('motion',motion);url.searchParams.set('wallField',field);
  await source.goto(url.href);await source.bringToFront();
  await source.locator('#overlay-root').waitFor();
  await source.waitForFunction(()=>document.querySelector('#overlay-root').style.clipPath.includes('evenodd'));
  await studio.evaluate(()=>{
   const channel=new BroadcastChannel('myrqyry-overlay-kit-v1');
   for(let i=0;i<30;i++)channel.postMessage({type:'message',message:{id:'zone'+i,timestamp:Date.now(),platform:'twitch',user:{name:'fox',badges:[]},parts:[{type:'emote',emote:{id:'heart',code:'heart',url:'/assets/heart.svg',overlays:[],modifiers:[]}}]}});
   channel.close();
  });
  await source.waitForFunction(()=>document.querySelectorAll('[data-wall-item]').length===30&&[...document.querySelectorAll('[data-wall-item] img')].every(img=>img.complete&&img.naturalWidth>0));
  await source.waitForTimeout(300);
  if(motion==='collide'){
   const overlaps=await source.evaluate(async()=>{
    let hits=0;
    for(let n=0;n<20;n++){
     await new Promise(requestAnimationFrame);
     for(const e of document.querySelectorAll('[data-wall-item]')){
      const b=e.getBoundingClientRect();if(e.style.visibility!=='hidden'&&b.left<420-.05&&b.right>180+.05&&b.top<320-.05&&b.bottom>80+.05)hits++;
     }
    }
    return hits;
   });
   assert.equal(overlaps,0);
  }
  for(let i=0;i<3;i++){
   const sample=pixels(await source.screenshot({omitBackground:true}),180,80,240,240);
   assert.equal(sample.insideMaxAlpha,0,motion+'/'+field);assert.ok(sample.nonzero);
  }
  results.push(motion+'/'+field);
 }
 await source.setViewportSize({width:400,height:300});await source.waitForTimeout(250);
 const resized=pixels(await source.screenshot({omitBackground:true}),120,60,160,180);
 assert.equal(resized.insideMaxAlpha,0);assert.ok(resized.nonzero);
 await studio.bringToFront();await studio.locator('#search-options').fill('Reserve camera');
 await studio.locator('#opt-wallSafeZone').uncheck();
 await studio.waitForFunction(()=>!document.querySelector('#wall-preview').contentDocument?.querySelector('#overlay-root')?.style.clipPath.includes('evenodd'));
 assert.deepEqual(errors,[]);
 console.log({protectedModes:results,zeroAlphaInRegion:true,collisionNoIntersections:true,resized:true,studioLiveToggle:true,urlRoundTrip:true});
}finally{await browser?.close();await server.close();}
