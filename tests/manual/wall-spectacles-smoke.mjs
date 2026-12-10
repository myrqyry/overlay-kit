import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
import {WebSocketServer} from 'ws';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-wall-spectacles',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error',plugins:[{name:'spectacle-fixture',configureServer(s){s.middlewares.use('/api/live/status',(_req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({service:'overlay-kit-live',mode:'local',platform:'twitch',websocketPath:'/live'}));});}}]});
const wss=new WebSocketServer({noServer:true});
server.httpServer.on('upgrade',(req,socket,head)=>{if(new URL(req.url,'http://localhost').pathname==='/live')wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));});
wss.on('connection',ws=>ws.send(JSON.stringify({type:'status',status:{channel:'garden',platform:'twitch',state:'connected',emotes:'ready',badges:'ready',error:null}})));
const styles=['fireworks','spiral','fountain','conga','pyramid','fling-stick','rain-bounce'];
const rules=styles.map(s=>'!'+s+' -> '+s+' @mods cd:1s art:emotes 6s').join('\n');
const emit=(event)=>{for(const ws of wss.clients)ws.send(JSON.stringify({type:'event',event}));};
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const context=await browser.newContext({viewport:{width:450,height:800}}),errors=[];
 await context.route('https://example.invalid/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="16" fill="#ff00ff"/></svg>'}));
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];await page.goto(base+'wall.html?channel=garden&wallTriggers='+encodeURIComponent(rules));
 for(let i=0;i<100&&wss.clients.size<1;i++)await new Promise(r=>setTimeout(r,30));assert.equal(wss.clients.size,1);
 const emitCommand=(s,id)=>emit({type:'message',message:{id,timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'twitch:garden',user:{id:'fox',username:'fox',name:'Fox',roles:['moderator'],badges:[]},parts:[{type:'text',text:'!'+s+' '},{type:'emote',emote:{id:'test',code:'test',url:'https://example.invalid/test.svg',overlays:[],modifiers:[],animated:false}}]}});
 for(const s of styles){
  emitCommand(s,s);await page.locator('.overlay-trigger-scene[data-effect="'+s+'"]').waitFor({state:'attached'});
  await page.waitForFunction(()=>document.querySelectorAll('.overlay-spectacle-path[data-artwork=ready]').length>=28);
  const first=page.locator('.overlay-spectacle-path').first();
  const inspect=()=>first.evaluate(el=>({transform:getComputedStyle(el).transform,animations:el.getAnimations().length,box:el.getBoundingClientRect().toJSON()}));
  const a=await inspect();await page.waitForTimeout(350);const b=await inspect();
  assert.ok(a.animations===1&&b.animations===1);assert.notEqual(a.transform,b.transform,s+' motion');assert.ok(b.box.width>0&&b.box.height>0);assert.equal(await page.locator('.overlay-trigger-scene').count(),1);
  emit({type:'delete',messageId:s});await page.locator('.overlay-spectacle-path').first().waitFor({state:'detached'});
 }
 await page.waitForTimeout(1100);await page.emulateMedia({reducedMotion:'reduce'});emitCommand('fireworks','reduced');await page.locator('.overlay-trigger-scene[data-effect=fireworks]').waitFor({state:'attached'});assert.equal(await page.locator('.overlay-spectacle-path').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS: seven source spectacles, decoded emote art, actual changing transforms, moderation cleanup and reduced motion at 450×800');
}finally{await browser?.close();for(const ws of wss.clients)ws.terminate();wss.close();await server.close();}
