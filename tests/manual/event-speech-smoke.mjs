// Actual source and Studio routing with a controlled speech engine.
// Separately probe unmodified Chromium's native local voice availability.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
import {WebSocketServer} from 'ws';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-event-speech',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error',plugins:[{name:'speech-fixture',configureServer(s){s.middlewares.use('/api/live/status',(_req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({service:'overlay-kit-live',mode:'local',platform:'twitch',websocketPath:'/live'}));});}}]});
const wss=new WebSocketServer({noServer:true});
server.httpServer.on('upgrade',(req,socket,head)=>{if(req.url==='/live')wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));});
wss.on('connection',ws=>ws.send(JSON.stringify({type:'status',status:{channel:'garden',platform:'twitch',state:'connected',emotes:'ready',badges:'ready',error:null}})));
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-background-timer-throttling']});
 const base=server.resolvedUrls.local[0];
 const native=await browser.newPage();await native.goto(base+'events.html?live=0');
 await native.waitForTimeout(500);
 const nativeVoices=await native.evaluate(()=>window.speechSynthesis?.getVoices().filter(v=>v.localService).map(v=>v.name)??[]);
 await native.close();
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),errors=[];
 await context.addInitScript(()=>{
  const local={voiceURI:'fixture-local',name:'Fixture local',lang:'en-US',localService:true,default:true};
  const remote={...local,voiceURI:'fixture-remote',name:'Fixture remote',localService:false};
  window.speechProbe={spoken:[],cancelled:0};
  const synth=new EventTarget();Object.assign(synth,{speaking:false,pending:false,paused:false,getVoices:()=>[remote,local],speak(u){window.speechProbe.spoken.push({text:u.text,voice:u.voice.voiceURI,rate:u.rate,volume:u.volume});this.speaking=true;},cancel(){window.speechProbe.cancelled++;this.speaking=false;}});
  Object.defineProperty(window,'speechSynthesis',{value:synth});
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
  localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:false,avatars:false,events:true}));
 });
 const open=async path=>{const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base+path);return p;};
 const on=await open('events.html?channel=garden&eventSpeech=1&eventSpeechVoice=fixture-local&eventSpeechRate=1.2&eventDuration=2&eventExit=none');
 const off=await open('events.html?channel=garden&eventDuration=2&eventExit=none');
 for(let i=0;i<100&&wss.clients.size<2;i++)await new Promise(r=>setTimeout(r,30));assert.equal(wss.clients.size,2);
 const emit=(type,id,measurements={})=>{const signal={schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'live'},event:{type,id,occurredAtMs:Date.now(),receivedAtMs:Date.now()},actor:{platform:'twitch',username:'Fox',displayName:'Fox https://example.invalid'},measurements,message:{id:'q',text:'private quote'}};
 for(const ws of wss.clients)ws.send(JSON.stringify({type:'signal',signal}));};
 emit('cheer','low',{bits:499});emit('cheer','high',{bits:500});
 await on.waitForFunction(()=>window.speechProbe.spoken.length===1);
 const first=await on.evaluate(()=>window.speechProbe.spoken[0]);
 assert.match(first.text,/500 bits/);assert.doesNotMatch(first.text,/https|private quote/);assert.equal(first.voice,'fixture-local');assert.equal(first.rate,1.2);
 await on.waitForFunction(()=>window.speechProbe.cancelled===1);
 assert.equal(await off.evaluate(()=>window.speechProbe.spoken.length),0);
 const studio=await open('');await studio.locator('#edit-events').click();await studio.locator('#events-preview[data-preview-ready=true]').waitFor();
 await studio.locator('#search-options').fill('Local speech readout');await studio.locator('#opt-eventSpeechEnabled').check();
 await studio.locator('#search-options').fill('Local speech voice');const select=studio.locator('#opt-eventSpeechVoice');
 assert.equal(await select.locator('option[value=fixture-remote]').count(),0);await select.selectOption('fixture-local');
 await studio.locator('#event-speech-audition').click();
 assert.equal(await studio.evaluate(()=>window.speechProbe.spoken.length),1);
 assert.equal(new URL(await studio.locator('#events-url').evaluate(e=>e.href)).searchParams.get('eventSpeechVoice'),'fixture-local');
 await studio.evaluate(()=>{const f=document.querySelector('#events-preview');f.contentWindow.postMessage({type:'overlay-kit-event-preview',replace:true,signal:{schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'preview',origin:'test'},event:{type:'donation',id:'preview',occurredAtMs:Date.now(),receivedAtMs:Date.now()},measurements:{amount:'10',currency:'USD'}}},location.origin);});
 await studio.frameLocator('#events-preview').locator('.overlay-event-alert[data-event-type=donation]').waitFor();
 assert.equal(await studio.frameLocator('#events-preview').locator('body').evaluate(()=>window.speechProbe.spoken.length),0);
 assert.deepEqual(errors,[]);
 console.log({nativeLocalVoices:nativeVoices,controlledEngine:true,first,exitCancellation:true,previewSilent:true,remoteVoiceExcluded:true,studioAudition:true,urlRoundTrip:true,defaultOff:true});
}finally{await browser?.close();for(const ws of wss.clients)ws.terminate();wss.close();await server.close();}
