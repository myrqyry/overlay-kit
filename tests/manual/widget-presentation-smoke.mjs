// Actual source rendering and Studio URL controls; no external providers.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
import {WebSocketServer} from 'ws';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-widget-presentation',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error',plugins:[{name:'banner-fixture',configureServer(s){s.middlewares.use('/api/live/status',(_req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({service:'overlay-kit-live',mode:'local',platform:'twitch',websocketPath:'/live'}));});}}]});
const wss=new WebSocketServer({noServer:true});
server.httpServer.on('upgrade',(req,socket,head)=>{if(req.url==='/live')wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));});
wss.on('connection',ws=>ws.send(JSON.stringify({type:'status',status:{channel:'garden',platform:'twitch',state:'connected',emotes:'ready',badges:'ready',error:null}})));
const emit=(type,extra,origin='live')=>{const time=Date.now();const signal={schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin},event:{type,occurredAtMs:time,receivedAtMs:time},...extra};for(const ws of wss.clients)ws.send(JSON.stringify({type:'signal',signal}));};
const goal=current=>emit('goal',{engagement:{kind:'goal',id:'g',phase:'progress',title:'A long subscription milestone goal',current,target:100}});
const pin=()=>emit('message-pin',{pin:{phase:'set',messageId:'p',username:'Fox',text:'A very long pinned message that should fit into a single visual line without growing the banner height.'}},'replay');
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-background-timer-throttling']});
 const context=await browser.newContext({viewport:{width:480,height:600},deviceScaleFactor:1}),errors=[];
 const base=server.resolvedUrls.local[0],path='events.html?channel=garden&goal=1&charity=1&streamStatus=1&pinnedMessage=1&poll=1&widgetCountdown=1&widgetMotion=fade';
 const open=async p=>{const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base+p);return page;};
 const flat=await open(path),on=await open(path+'&widgetCompact=1&widgetDimAfter=5'),crisp=await open(path+'&widgetCompact=1&widgetDimAfter=5&eventCrispKey=1');
 await on.bringToFront();
 for(let i=0;i<100&&wss.clients.size<3;i++)await new Promise(r=>setTimeout(r,30));assert.equal(wss.clients.size,3);
 goal(55);emit('charity',{engagement:{kind:'charity',id:'c',phase:'progress',title:'Campaign',currentMoney:{value:1250,decimalPlaces:2,currency:'USD'},targetMoney:{value:5000,decimalPlaces:2,currency:'USD'}}});
 emit('stream-online',{stream:{live:true,id:'s',title:'A long live stream title'}});pin();
 emit('poll',{engagement:{kind:'poll',id:'poll',phase:'begin',title:'Choice',choices:[{id:'a',title:'A',votes:2}],expiresAtMs:Date.now()+60000}});
 const banners=on.locator('[data-widget-compact=true]');
 await on.waitForFunction(()=>document.querySelectorAll('[data-widget-compact=true]').length===4);
 const measure=page=>page.locator('.overlay-engagement-card').evaluateAll(nodes=>nodes.map(e=>({kind:e.dataset.kind??(e.classList.contains('overlay-pin-card')?'pin':'stream'),height:e.getBoundingClientRect().height,width:e.getBoundingClientRect().width,display:getComputedStyle(e).display,opacity:getComputedStyle(e).opacity,progress:e.querySelector('progress')?.value})));
 const compact=await measure(on),normal=await measure(flat);
 for(const c of compact.filter(c=>c.kind!=='poll')){
  assert.equal(c.display,'flex');assert.ok(c.height<44,JSON.stringify(c));assert.ok(c.width<=480);assert.ok(c.height<normal.find(n=>n.kind===c.kind).height);
 }
 assert.equal(compact.find(c=>c.kind==='goal').progress,55);assert.equal(compact.find(c=>c.kind==='charity').progress,12.5);
 assert.notEqual(compact.find(c=>c.kind==='poll').display,'flex');
 await on.setViewportSize({width:240,height:600});
 const narrow=await measure(on);assert.ok(narrow.filter(c=>c.kind!=='poll').every(c=>c.height<44&&c.width<=240));
 await on.locator('[data-kind=goal]').evaluate(e=>window.originalGoal=e);
 await on.waitForFunction(()=>Array.from(document.querySelectorAll('[data-widget-compact=true]')).every(e=>getComputedStyle(e).opacity==='0.65'),{},{timeout:10000});
 assert.equal(await crisp.locator('[data-widget-dimmed=true]').count(),0);
 pin();await on.waitForTimeout(100);assert.equal(await on.locator('.overlay-pin-card').getAttribute('data-widget-dimmed'),'true');
 goal(56);await on.waitForFunction(()=>getComputedStyle(document.querySelector('[data-kind=goal]')).opacity==='1');
 assert.ok(await on.locator('[data-kind=goal]').evaluate(e=>e===window.originalGoal&&e.querySelector('progress').value===56));
 assert.equal(await on.locator('.overlay-stream-card').getAttribute('data-widget-dimmed'),'true');
 await on.emulateMedia({reducedMotion:'reduce'});assert.equal(await on.locator('.overlay-stream-card').evaluate(e=>getComputedStyle(e).transitionDuration),'0s');
 const studio=await context.newPage();studio.on('pageerror',e=>errors.push(e.message));await studio.setViewportSize({width:1440,height:1000});
 await studio.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:false,avatars:false,events:true})));
 await studio.goto(base);await studio.locator('#edit-events').click();await studio.locator('#events-preview[data-preview-ready=true]').waitFor();
 await studio.locator('#search-options').fill('Compact persistent banners');await studio.locator('#opt-eventWidgetCompact').check();
 await studio.locator('#search-options').fill('Dim persistent banners after');await studio.locator('#opt-eventWidgetDimAfter').evaluate(e=>{e.value='15';e.dispatchEvent(new Event('change',{bubbles:true}));});
 const u=new URL(await studio.locator('#events-url').evaluate(e=>e.href));assert.equal(u.searchParams.get('widgetCompact'),'1');assert.equal(u.searchParams.get('widgetDimAfter'),'15');
 assert.deepEqual(errors,[]);
 console.log({compact:compact.map(({kind,height})=>({kind,height})),normal:normal.map(({kind,height})=>({kind,height})),narrow:narrow.filter(c=>c.kind!=='poll').map(({kind,height,width})=>({kind,height,width})),dimOpacity:.65,duplicatePinDidNotWake:true,goalUpdateWokeSameCard:true,crispExcluded:true,reducedMotion:true,studioUrl:true});
}finally{await browser?.close();for(const ws of wss.clients)ws.terminate();wss.close();await server.close();}
