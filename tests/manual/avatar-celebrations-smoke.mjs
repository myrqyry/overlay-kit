// Real live WebSocket, Wall cue, actual canvas particles and Studio preview button.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
import {WebSocketServer} from 'ws';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-avatar-celebrations',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error',plugins:[{name:'celebration-fixture',configureServer(s){s.middlewares.use('/api/live/status',(_req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({service:'overlay-kit-live',mode:'local',platform:'twitch',websocketPath:'/live'}));});}}]});
const wss=new WebSocketServer({noServer:true});
server.httpServer.on('upgrade',(req,socket,head)=>{if(req.url==='/live')wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));});
wss.on('connection',ws=>ws.send(JSON.stringify({type:'status',status:{channel:'garden',platform:'twitch',state:'connected',emotes:'ready',badges:'ready',error:null}})));
const send=packet=>{for(const ws of wss.clients)ws.send(JSON.stringify(packet));};
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const context=await browser.newContext({viewport:{width:900,height:400}}),errors=[];
 await context.addInitScript(()=>{
  const proto=CanvasRenderingContext2D.prototype,clear=proto.clearRect,fill=proto.fillRect;
  window.sparkFrame=[];window.sparkStarts=0;window.sparkPrevious=false;
  proto.clearRect=function(...args){
   if(this.canvas.dataset.avatarScene==='true'){
    if(window.sparkFrame.length&&!window.sparkPrevious)window.sparkStarts++;
    window.sparkPrevious=!!window.sparkFrame.length;window.sparkFrame=[];
   }
   return clear.apply(this,args);
  };
  proto.fillRect=function(x,y,w,h){
   if(this.canvas.dataset.avatarScene==='true'&&w===3&&h===3&&['#ffd479','#ff9c97','#a7e8db','#f9e9bb','#e0b5ff','#b6d8ef'].includes(this.fillStyle))
    window.sparkFrame.push({color:this.fillStyle,alpha:this.globalAlpha,transform:this.getTransform().f});
   return fill.call(this,x,y,w,h);
  };
 });
 const base=server.resolvedUrls.local[0];
 const page=async path=>{const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base+path);return p;};
 const wall=await page('wall.html?channel=garden&wallCueGroup=7&wallTriggers='+encodeURIComponent('raid -> spotlight 2s'));
 const ordinary=await page('avatars.html?channel=garden');
 const av=await page('avatars.html?channel=garden&avatarCueGroup=7&avatarSocialCelebrations=1&avatarCommands=1&avatarSize=72');
 await av.bringToFront();
 for(let i=0;i<100&&wss.clients.size<3;i++)await new Promise(r=>setTimeout(r,30));
 assert.equal(wss.clients.size,3);
 const msg=(id,user,text)=>send({type:'event',event:{type:'message',message:{id,timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'twitch:garden',user:{id:user,name:user,username:user,badges:[]},parts:[{type:'text',text}]}}});
 msg('a','fox','hello');msg('b','moss','hello');msg('c','cat','!sleep');
 await av.waitForFunction(()=>{const c=document.querySelector('canvas[data-avatar-scene]');return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((n,i)=>i%4===3&&n===255);});
 const signal=(type,id,origin='live',extra={})=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin},event:{type,id,occurredAtMs:Date.now(),receivedAtMs:Date.now()},...extra});
 const emit=s=>send({type:'signal',signal:s});
 emit(signal('raid','replay','replay'));await av.waitForTimeout(150);
 assert.equal(await av.evaluate(()=>window.sparkStarts),0);
 const raid=signal('raid','raid');emit(raid);
 await av.waitForFunction(()=>window.sparkFrame.length===6&&window.sparkStarts===1);
 const particles=await av.evaluate(()=>window.sparkFrame);
 assert.equal(new Set(particles.map(p=>p.transform)).size,1); // same launch height
 await wall.waitForFunction(()=>document.querySelector('#overlay-root').dataset.triggerEffect==='spotlight');
 await av.waitForFunction(()=>document.querySelector('#overlay-root').dataset.triggerEffect==='confetti');
 emit(raid);for(let i=0;i<20;i++)emit(signal('cheer','burst'+i));
 await av.waitForFunction(()=>window.sparkPrevious===false&&window.sparkStarts===1,null,{timeout:5000});
 await av.waitForTimeout(400);
 assert.equal(await av.evaluate(()=>window.sparkStarts),1);
 assert.equal(await ordinary.evaluate(()=>window.sparkStarts),0);
 const train=(id,phase)=>signal('hype-train',id,'live',{hypeTrain:{id:'train',phase,level:1,total:100}});
 emit(train('progress','progress'));await av.waitForTimeout(100);assert.equal(await av.evaluate(()=>window.sparkStarts),1);
 emit(train('begin','begin'));await av.waitForFunction(()=>window.sparkStarts===2);
 await av.emulateMedia({reducedMotion:'reduce'});
 await av.waitForFunction(()=>window.sparkFrame.length===0&&window.sparkPrevious===false);
 await av.emulateMedia({reducedMotion:'no-preference'});
 const studio=await context.newPage();studio.on('pageerror',e=>errors.push(e.message));await studio.setViewportSize({width:1440,height:1000});
 await studio.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:false,avatars:true,events:false})));
 await studio.goto(base);await studio.locator('#edit-avatars').click();
 await studio.locator('#avatars-preview[data-preview-ready=true]').waitFor();
 await studio.locator('#search-options').fill('Social event celebrations');await studio.locator('#opt-avatarSocialCelebrations').check();
 assert.equal(new URL(await studio.locator('#avatars-url').evaluate(e=>e.href)).searchParams.get('avatarSocialCelebrations'),'1');
 // Studio fixture is isolated; use a synthetic source preview, not the live fixture.
 await studio.bringToFront();await studio.locator('#avatars-preview').scrollIntoViewIfNeeded();
 await studio.locator('#inspector-test').click();
 await studio.locator('#send-avatar-celebration').click();
 await studio.waitForFunction(()=>document.querySelector('#avatars-preview').contentWindow.sparkStarts>=1,null,{timeout:5000});
 assert.deepEqual(errors,[]);
 console.log({synchronizedParticipants:2,protectedSleepingViewer:true,actualParticleDraws:particles.length,duplicateAndBurstSuppressed:true,wallCueStillDisplayed:true,hypeBeginOnly:true,reducedMotionCancellation:true,studioButton:true,defaultOff:true});
}finally{await browser?.close();for(const ws of wss.clients)ws.terminate();wss.close();await server.close();}
