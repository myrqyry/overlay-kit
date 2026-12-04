// Actual source WebSocket + Studio controls; record native canvas text calls and pixels.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
import {WebSocketServer} from 'ws';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-avatar-speech',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error',plugins:[{name:'speech-fixture',configureServer(s){s.middlewares.use('/api/live/status',(_req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({service:'overlay-kit-live',mode:'local',platform:'twitch',websocketPath:'/live'}));});}}]});
const wss=new WebSocketServer({noServer:true});
server.httpServer.on('upgrade',(req,socket,head)=>{if(req.url==='/live')wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));});
wss.on('connection',ws=>ws.send(JSON.stringify({type:'status',status:{channel:'garden',platform:'twitch',state:'connected',emotes:'ready',badges:'ready',error:null}})));
const send=packet=>{for(const ws of wss.clients)ws.send(JSON.stringify(packet));};
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-background-timer-throttling']});
 const context=await browser.newContext({viewport:{width:240,height:160},deviceScaleFactor:1}),errors=[];
 await context.addInitScript(()=>{
  const proto=CanvasRenderingContext2D.prototype,clear=proto.clearRect,fill=proto.fillText;
  window.speechFrame=[];
  proto.clearRect=function(...args){if(this.canvas.dataset.avatarScene==='true')window.speechFrame=[];return clear.apply(this,args);};
  proto.fillText=function(text,x,y,maxWidth){if(this.canvas.dataset.avatarScene==='true')window.speechFrame.push({text,x,y,maxWidth,font:this.font,m:this.getTransform().toJSON()});return fill.call(this,text,x,y,maxWidth);};
 });
 const base=server.resolvedUrls.local[0];
 const page=async path=>{const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base+path);return p;};
 const normal=await page('avatars.html?channel=garden&avatarNames=0');
 const av=await page('avatars.html?channel=garden&avatarSpeechBubbles=1&avatarNames=0&avatarSize=110');
 await av.bringToFront();
 for(let i=0;i<100&&wss.clients.size<2;i++)await new Promise(r=>setTimeout(r,30));
 assert.equal(wss.clients.size,2);
 const msg=(id,parts,replay=false)=>send({type:'event',event:{type:'message',...(replay?{replay:true}:{}),message:{id,timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'twitch:garden',user:{id:'fox',name:'Fox',username:'fox',badges:[]},parts}}});
 const plain=text=>[{type:'text',text}];
 const read=()=>av.evaluate(()=>window.speechFrame.filter(x=>x.font.includes('bold 10px')));
 msg('replay',plain('replay hidden'),true);await av.waitForTimeout(100);assert.equal((await read()).length,0);
 msg('one',plain('The quick brown fox jumps over a very sleepy little creature.'));
 await av.waitForFunction(()=>window.speechFrame.filter(x=>x.font.includes('bold 10px')).length===3);
 const lines=await read();assert.equal(lines.length,3);
 assert.match(lines.at(-1).text,/…$/);
 for(const line of lines){
   const x=line.m.e,y=line.m.f+line.y*line.m.d;
   assert.ok(y>0&&y<160);assert.ok(x-line.maxWidth*line.m.a/2>=0&&x+line.maxWidth*line.m.a/2<=240);
 }
 assert.ok(await av.locator('canvas[data-avatar-scene]').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return d.some((v,i)=>i%4===3&&v===255);}));
 assert.equal(await normal.evaluate(()=>window.speechFrame.filter(x=>x.font.includes('bold 10px')).length),0);
 send({type:'event',event:{type:'delete',messageId:'one'}});
 await av.waitForFunction(()=>!window.speechFrame.some(x=>x.font.includes('bold 10px')));
 msg('one',plain('The quick brown fox jumps over a very sleepy little creature.'));await av.waitForTimeout(100);assert.equal((await read()).length,0);
 msg('command',plain('!dance'));await av.waitForTimeout(100);assert.equal((await read()).length,0);
 msg('emote',[{type:'emote',emote:{id:'heart',code:'heart',url:'/assets/heart.svg',overlays:[],modifiers:[]}}]);
 await av.waitForFunction(()=>window.speechFrame.some(x=>x.text==='heart'));
 msg('cjk',plain('こんにちは世界こんにちは世界こんにちは世界こんにちは世界'));
 await av.waitForFunction(()=>window.speechFrame.filter(x=>x.font.includes('bold 10px')).length>=2&&window.speechFrame.some(x=>x.text.includes('こんにちは')));
 assert.ok((await read()).length<=3);
 const studio=await context.newPage();studio.on('pageerror',e=>errors.push(e.message));await studio.setViewportSize({width:1440,height:1000});
 await studio.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:false,avatars:true,events:false})));
 await studio.goto(base);await studio.locator('#edit-avatars').click();await studio.locator('#avatars-preview[data-preview-ready=true]').waitFor();
 await studio.locator('#search-options').fill('Mini speech bubbles');const control=studio.locator('#opt-avatarSpeechBubbles');assert.equal(await control.isChecked(),false);await control.check();
 assert.equal(new URL(await studio.locator('#avatars-url').evaluate(e=>e.href)).searchParams.get('avatarSpeechBubbles'),'1');
 await studio.bringToFront();await studio.locator('#avatars-preview').scrollIntoViewIfNeeded();
 await studio.evaluate(()=>{const f=document.querySelector('#avatars-preview');f.contentWindow.postMessage({type:'overlay-kit-simulated-chat',message:{id:'preview-speech',sourceId:'preview:simulator',timestamp:Date.now(),platform:'twitch',user:{id:'test',name:'Test',badges:[]},parts:[{type:'text',text:'speech preview marker'}]}},location.origin);});
 await studio.waitForFunction(()=>document.querySelector('#avatars-preview').contentWindow.speechFrame.some(x=>x.text.includes('speech preview')));
 await control.uncheck();
 await studio.waitForFunction(()=>!document.querySelector('#avatars-preview').contentWindow.speechFrame.some(x=>x.text.includes('speech preview')));
 assert.deepEqual(errors,[]);
 console.log({lines:lines.map(l=>l.text),withinCanvas:true,deletedAndDuplicateSuppressed:true,commandExcluded:true,emoteThoughtPreserved:true,cjkWrapped:true,defaultOff:true,studioToggleAndUrl:true});
}finally{await browser?.close();for(const ws of wss.clients)ws.terminate();wss.close();await server.close();}
