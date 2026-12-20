import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {readFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
import {WebSocketServer} from 'ws';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-wall-spectacles',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error',plugins:[{name:'spectacle-fixture',configureServer(s){s.middlewares.use('/api/live/status',(_req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({service:'overlay-kit-live',mode:'local',platform:'twitch',websocketPath:'/live'}));});}}]});
const wss=new WebSocketServer({noServer:true});
server.httpServer.on('upgrade',(req,socket,head)=>{if(new URL(req.url,'http://localhost').pathname==='/live')wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));});
wss.on('connection',ws=>ws.send(JSON.stringify({type:'status',status:{channel:'garden',platform:'twitch',state:'connected',emotes:'ready',badges:'ready',error:null}})));
const styles=['fireworks','spiral','fountain','conga','pyramid','fling-stick','rain-bounce','small-pyramid','wave','heart','code-lines','coaster','stampede','cube','gg','domino','march','pyramid-collapse','pinball','dance','orbit','text'];
const rules=styles.map(s=>'!'+s+' -> '+s+' @mods cd:1s art:emotes 6s').join('\n');
const emit=(event)=>{for(const ws of wss.clients)ws.send(JSON.stringify({type:'event',event}));};
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const context=await browser.newContext({viewport:{width:450,height:800}}),errors=[];
 await context.route('https://example.invalid/**',r=>r.fulfill({contentType:'image/svg+xml',body:readFileSync(resolve(root,'public/assets/smile.svg'),'utf8')}));
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];await page.goto(base+'wall.html?channel=garden&wallTriggers='+encodeURIComponent(rules));
 for(let i=0;i<100&&wss.clients.size<1;i++)await new Promise(r=>setTimeout(r,30));assert.equal(wss.clients.size,1);
 const emitCommand=(s,id)=>emit({type:'message',message:{id,timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'twitch:garden',user:{id:'fox',username:'fox',name:'Fox',roles:['moderator'],badges:[]},parts:[{type:'text',text:'!'+s+(s==='text'?' HI':' ')},{type:'emote',emote:{id:'test',code:'test',url:'https://example.invalid/test.svg',overlays:[],modifiers:[],animated:false}}]}});
 for(const s of styles){
  emitCommand(s,s);await page.locator('.overlay-trigger-scene[data-effect="'+s+'"]').waitFor({state:'attached'});
  const expected=({fireworks:57,'small-pyramid':15,pyramid:28,'pyramid-collapse':28,cube:26,gg:34,domino:24,march:30,pinball:24,dance:24,orbit:24,text:20})[s]??36;
  await page.waitForFunction(n=>document.querySelectorAll('.overlay-spectacle-path[data-artwork=ready]').length===n,expected);
  const paths=page.locator('.overlay-spectacle-path');
  const first=paths.nth(s==='pyramid'?27:s==='small-pyramid'?14:0);
  const inspect=()=>first.evaluate(el=>({transform:getComputedStyle(el).transform,animations:el.getAnimations().length,box:el.getBoundingClientRect().toJSON()}));
  if(s==='fireworks'){
   const sample=async(fraction)=>paths.evaluateAll((es,f)=>es.map(e=>{
    const a=e.getAnimations()[0];a.pause();a.currentTime=f*6000;
    for(const g of e.querySelector('.overlay-spectacle-glyph').getAnimations()){g.pause();g.currentTime=f*6000;}
    const r=e.getBoundingClientRect(),style=getComputedStyle(e);
    return {group:e.dataset.fireworkGroup,role:e.dataset.spectacleRole,layer:e.dataset.fireworkLayer,x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,opacity:Number(style.opacity),trail:getComputedStyle(e,'::before').backgroundImage};
   }),fraction);
   const early=await sample(.12);
   assert.equal(early.filter(p=>p.role==='spark'&&p.opacity>0).length,0,'no prematurely visible sparks');
   assert.equal(early.filter(p=>p.role==='rocket'&&p.opacity>.1).length,1);
   const burst=await sample(.40);
   assert.ok(burst.filter(p=>p.role==='spark'&&p.opacity>.5).length>=30);
   assert.ok(burst.filter(p=>p.role==='spark'&&p.opacity>.5).every(p=>p.trail.includes('gradient')));
   const ring=page.locator('.overlay-firework-ring');assert.equal(await ring.count(),3);
   for(const viewport of [{width:450,height:800},{width:1280,height:720}]){
    await page.setViewportSize(viewport);
    const mid=await sample(.45);
    assert.ok(mid.filter(p=>p.opacity>.5).every(p=>p.x-p.w/2>=0&&p.x+p.w/2<=viewport.width&&p.y-p.w/2>=viewport.height*.1&&p.y+p.w/2<=viewport.height));
    if(process.env.SPECTACLE_GALLERY){
     mkdirSync(process.env.SPECTACLE_GALLERY,{recursive:true});
     await ring.evaluateAll(es=>es.forEach(e=>{const a=e.getAnimations()[0];a.pause();a.currentTime=2700;}));
     await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.overlay-trigger-scene')).opacity)>.95);
     await page.screenshot({path:join(process.env.SPECTACLE_GALLERY,'fireworks-'+viewport.width+'.png')});
    }
   }
   await page.setViewportSize({width:450,height:800});
   const late=await sample(.99);assert.ok(late.every(p=>p.opacity===0),'all sparks fade within cue');
  }else if(['cube','gg','domino','march','pyramid-collapse','pinball','dance','orbit','text'].includes(s)){
   // Seek the actual CSS timelines: this exercises rendered transforms and
   // is deterministic even when a stagger has not yet reached its first item.
   const sample=async (fraction)=>paths.evaluateAll((es,f)=>es.map(e=>{
    const a=e.getAnimations()[0],t=a.effect.getTiming();a.pause();a.currentTime=Number(t.delay)+Number(t.duration)*f;
    const r=e.getBoundingClientRect(),style=getComputedStyle(e);return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,transform:style.transform,opacity:Number(style.opacity)};
   }),fraction);
   const a=await sample(s==='pyramid-collapse'?.55:.15),b=await sample(.8);
   assert.ok(a.filter((p,i)=>p.transform!==b[i].transform||p.opacity!==b[i].opacity).length>=a.length*.8,s+' changing poses');
   assert.ok(b.every(p=>Number.isFinite(p.x)&&p.w>0&&p.h>0),s+' finite geometry');
   if(s==='text'){
    const p=await sample(.65);
    assert.equal(p.length,20);
    assert.equal(new Set(p.map(v=>Math.round(v.y))).size,5);
    assert.equal(new Set(p.map(v=>Math.round(v.x))).size,6);
    assert.ok(p.every(v=>v.opacity>.9&&v.x-v.w/2>=0&&v.x+v.w/2<=450));
   }else if(s==='pinball'){
    const p=await sample(.25),q=await sample(.5);
    assert.ok(p.every(v=>v.x>=0&&v.x<=450&&v.y>=0&&v.y<=800));
    assert.ok(p.some((v,i)=>Math.abs(v.x-q[i].x)>100));
   }else if(s==='dance'){
    const p=await sample(.5);
    assert.ok(p[5].x>p[0].x&&p[18].y>p[0].y);
    assert.ok(new Set(p.map(v=>Math.round(v.x))).size===6);
   }else if(s==='orbit'){
    const p=await sample(.25),q=await sample(.5);
    assert.ok(Math.abs(p[0].x-q[0].x)<1&&Math.abs(p[0].y-q[0].y)<1);
    assert.ok(p[0].w>Math.max(...p.slice(1).map(v=>v.w))*1.5);
    assert.ok(p.slice(1).every((v,i)=>Math.hypot(v.x-q[i+1].x,v.y-q[i+1].y)>10));
   }else if(s==='gg'){
    const p=await sample(.65);
    assert.equal(new Set(p.map(v=>Math.round(v.x))).size,10);
    assert.equal(new Set(p.map(v=>Math.round(v.y))).size,5);
    assert.ok(p.every(v=>v.opacity>.9&&v.x-v.w/2>=0&&v.x+v.w/2<=450));
   }else if(s==='cube'){
    const p=await sample(.375);
    assert.ok(new Set(p.map(v=>Math.round(v.w))).size>3,'perspective depth');
    assert.ok(p.every(v=>v.x-v.w/2>=0&&v.x+v.w/2<=450&&v.y-v.h/2>=0&&v.y+v.h/2<=800));
   }else if(s==='pyramid-collapse'){
    assert.ok(b.filter((p,i)=>p.y>a[i].y+50).length>=20,'falling stack');
   }else if(s==='march'){
    const p=await sample(.5);
    assert.ok(p[5].x>p[0].x&&p[24].y>p[0].y,'marching ranks');
   }else if(s==='domino'){
    assert.ok(b[0].transform!==a[0].transform&&b[12].transform!==a[12].transform,'opposing chain directions');
   }
   // Optional screenshot evidence from the actual source, not a mockup.
   if(process.env.SPECTACLE_GALLERY){
    mkdirSync(process.env.SPECTACLE_GALLERY,{recursive:true});
    if(s==='domino'){
     await paths.evaluateAll(es=>es.forEach(e=>{const a=e.getAnimations()[0];a.pause();a.currentTime=2200;}));
    }else await sample(s==='cube'?.375:s==='pyramid-collapse'?.8:s==='march'?.5:.65);
    await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.overlay-trigger-scene')).opacity)>.95);
    await page.screenshot({path:join(process.env.SPECTACLE_GALLERY,s+'.png')});
   }
  }else{
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('.overlay-spectacle-path')).some(e=>Number(getComputedStyle(e).opacity)>.2));
   const a=await inspect();await page.waitForTimeout(350);const b=await inspect();
   assert.ok(a.animations===1&&b.animations===1);assert.notEqual(a.transform,b.transform,s+' motion');assert.ok(b.box.width>0&&b.box.height>0);
  }
  assert.equal(await page.locator('.overlay-trigger-scene').count(),1);
  emit({type:'delete',messageId:s});await page.locator('.overlay-spectacle-path').first().waitFor({state:'detached'});
 }
 // Reject unapproved argument shapes without starting a cue.
 emit({type:'message',message:{id:'bad-text',timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'twitch:garden',user:{name:'Fox',roles:['moderator'],badges:[]},parts:[{type:'text',text:'!text <b>'}]}});
 await page.waitForTimeout(150);assert.equal(await page.locator('.overlay-spectacle-path').count(),0);
 // Verify the densest four-character formation at both orientations.
 await page.waitForTimeout(1100);
 emit({type:'message',message:{id:'text-four',timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'twitch:garden',user:{name:'Fox',roles:['moderator'],badges:[]},parts:[{type:'text',text:'!text 8888'}]}});
 await page.locator('.overlay-trigger-scene[data-effect="text"]').waitFor({state:'attached'});
 await page.waitForFunction(()=>document.querySelectorAll('[data-spectacle-role="text"][data-artwork="ready"]').length===52);
 await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.overlay-trigger-scene')).opacity)>.95);
 const textPaths=page.locator('[data-spectacle-role="text"]');
 await textPaths.evaluateAll(es=>es.forEach(e=>{const a=e.getAnimations()[0];a.pause();a.currentTime=Number(a.effect.getTiming().delay)+Number(a.effect.getTiming().duration)*.65;}));
 for(const viewport of [{width:450,height:800},{width:1280,height:720}]){
  await page.setViewportSize(viewport);
  const fit=await textPaths.evaluateAll(es=>es.every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&Number(getComputedStyle(e).opacity)>.95;}));
  assert.ok(fit,'four-character formation fits '+viewport.width+'x'+viewport.height);
  if(process.env.SPECTACLE_GALLERY)await page.screenshot({path:join(process.env.SPECTACLE_GALLERY,'text-'+viewport.width+'.png')});
 }
 await page.setViewportSize({width:450,height:800});
 emit({type:'delete',messageId:'text-four'});await page.locator('.overlay-spectacle-path').first().waitFor({state:'detached'});
 // Command without embedded art borrows recent admitted room art.
 await page.waitForTimeout(1100);
 emit({type:'message',message:{id:'recent',timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'twitch:garden',user:{id:'fox',username:'fox',name:'Fox',roles:[],badges:[]},parts:[{type:'emote',emote:{id:'test',code:'test',url:'https://example.invalid/test.svg',overlays:[],modifiers:[],animated:false}}]}});
 await page.waitForTimeout(100);
 emit({type:'message',message:{id:'plain',timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'twitch:garden',user:{id:'fox',username:'fox',name:'Fox',roles:['moderator'],badges:[]},parts:[{type:'text',text:'!pyramid'}]}});
 await page.locator('.overlay-trigger-scene[data-effect="pyramid"]').waitFor({state:'attached'});
 assert.ok((await page.locator('.overlay-spectacle-glyph img').first().getAttribute('src')).startsWith('https://example.invalid/'));
 // Seek the actual rendered timelines into their held formation and verify
 // bottom row and apex centers, not just declarations.
 const slots=await page.locator('[data-spectacle-role="pyramid"]').evaluateAll(es=>es.map(e=>{
  const a=e.getAnimations()[0],t=a.effect.getTiming();a.pause();a.currentTime=Number(t.delay)+Number(t.duration)*.65;
  const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};
 }));
 assert.equal(slots.length,28);
 assert.ok(Math.abs(slots[0].x-225)<3);
 assert.ok(slots[21].x<slots[0].x&&slots[27].x>slots[0].x);
 assert.ok(slots[21].y>slots[0].y&&Math.abs(slots[21].y-slots[27].y)<2);
 emit({type:'delete',messageId:'recent'});await page.locator('.overlay-spectacle-path').first().waitFor({state:'detached'});
 await page.waitForTimeout(1100);await page.emulateMedia({reducedMotion:'reduce'});emitCommand('fireworks','reduced');await page.locator('.overlay-trigger-scene[data-effect=fireworks]').waitFor({state:'attached'});assert.equal(await page.locator('.overlay-spectacle-path').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS: twenty-two source spectacles, decoded emote art, actual changing transforms, plain command recent-art reuse, held pyramid, GG, projected cube, domino, marching, collapse, pinball, dance, orbit and custom text geometry (four characters at portrait and landscape sizes), moderation cleanup and reduced motion at 450×800');
}finally{await browser?.close();for(const ws of wss.clients)ws.terminate();wss.close();await server.close();}
