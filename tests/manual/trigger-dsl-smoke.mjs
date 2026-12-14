// Native Chromium source transport and audio nodes; no provider accounts.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
import {WebSocketServer} from 'ws';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-trigger-dsl',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error',plugins:[{name:'trigger-fixture',configureServer(s){s.middlewares.use('/api/live/status',(_req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({service:'overlay-kit-live',mode:'local',platform:'twitch',websocketPath:'/live'}));});}}]});
const wss=new WebSocketServer({noServer:true});
server.httpServer.on('upgrade',(req,socket,head)=>{if(new URL(req.url,'http://localhost').pathname==='/live')wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));});
wss.on('connection',ws=>ws.send(JSON.stringify({type:'status',status:{channel:'garden',platform:'twitch',state:'connected',emotes:'ready',badges:'ready',error:null}})));
const emit=packet=>{for(const ws of wss.clients)ws.send(JSON.stringify(packet));};
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding','--autoplay-policy=no-user-gesture-required']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),errors=[];
 await context.addInitScript(()=>{
  const Native=window.AudioContext;
  window.soundProbe=[];window.cueProbe=[];window.wsProbe=[];
  const BC=window.BroadcastChannel;
  window.BroadcastChannel=class extends BC{constructor(name){super(name);if(name.startsWith('overlay-kit-cue-v1:')){window.cueProbe.push(['open',name]);this.addEventListener('message',e=>window.cueProbe.push(['receive',e.data]));}}postMessage(p){if(this.name.startsWith('overlay-kit-cue-v1:'))window.cueProbe.push(['send',p]);return super.postMessage(p);}};
  const WS=window.WebSocket;window.WebSocket=class extends WS{constructor(...args){super(...args);this.addEventListener('message',e=>{try{const p=JSON.parse(e.data);window.wsProbe.push(p.type==='signal'?[p.type,p.signal.event.id]:[p.type,p.status?.channel,p.status?.state]);}catch{}});}};
  window.AudioContext=class extends Native{
   createBufferSource(){
    const node=super.createBufferSource(),start=node.start.bind(node);
    node.start=(...args)=>{window.soundProbe.push({duration:node.buffer?.duration,rate:node.buffer?.sampleRate});return start(...args);};
    return node;
   }
  };
  localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:true,chat:true,avatars:false,events:false}));
 });
 const base=server.resolvedUrls.local[0];
 const rules='cheer >= 500 -> confetti cd:20s sound:arcade 2s\n!hype -> pulse @vip sound:marimba 2s';
 const open=async(view,query)=>{const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base+view+'.html?'+query);return p;};
 const wall=await open('wall','channel=garden&wallTriggers='+encodeURIComponent(rules));
 const group=await open('wall','channel=garden&wallCueGroup=7&wallTriggers='+encodeURIComponent(rules));
 const events=await open('events','channel=garden&eventCueGroup=7&eventSound=off&eventDuration=1&eventExit=none');
 const off=await open('chat','channel=garden');
 for(let i=0;i<100&&wss.clients.size<4;i++)await new Promise(r=>setTimeout(r,30));assert.equal(wss.clients.size,4);
 await new Promise(r=>setTimeout(r,150));
 const effect=(p,v)=>p.waitForFunction(v=>document.querySelector('#overlay-root').dataset.triggerEffect===v,v,{polling:50,timeout:5000});
 const count=p=>p.evaluate(()=>window.soundProbe.length);
 const cheer=(id,bits,origin='live')=>emit({type:'signal',signal:{schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin},event:{type:'cheer',id,occurredAtMs:Date.now(),receivedAtMs:Date.now()},measurements:{bits}}});
 const msg=(id,roles)=>emit({type:'event',event:{type:'message',message:{id,timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'twitch:garden',user:{id:'fox',username:'fox',name:'Fox',roles,badges:[]},parts:[{type:'text',text:'!hype'}]}}});
 cheer('low',499);await wall.waitForTimeout(250);assert.equal(await count(wall),0);assert.equal(await wall.locator('#overlay-root').getAttribute('data-trigger-effect'),null);
 // Real gesture unlock, even when a source has no alert sound configured.
 await wall.mouse.click(40,40);await events.mouse.click(40,40);
 cheer('high',500);await effect(wall,'confetti');await wall.waitForFunction(()=>window.soundProbe.length===1,null,{polling:50});
 await effect(group,'confetti').catch(async e=>{console.log('group diagnostic',await group.locator('#overlay-root').evaluate(el=>({...el.dataset})),await group.evaluate(()=>({url:location.href,sounds:window.soundProbe,cues:window.cueProbe,ws:window.wsProbe})),errors);throw e;});assert.equal(await count(group),0);
 cheer('repeat',800);await wall.waitForTimeout(100);assert.equal(await count(wall),1);
 await effect(wall,undefined);
 // Wait for Events' existing alert queue to retire, then a coordinated command
 // has an idle Events audio owner. Disable social alerts in this fixture via wait.
 await events.waitForFunction(()=>!document.querySelector('.overlay-event-alert'),{},{timeout:30000});
 const before=await count(events);
 msg('no-role',[]);await wall.waitForTimeout(200);assert.equal(await count(wall),1);
 msg('vip',['vip']);await effect(wall,'pulse');await wall.waitForFunction(()=>window.soundProbe.length===2,null,{polling:50});
 await events.waitForFunction(n=>window.soundProbe.length===n+1,before,{polling:50,timeout:5000});assert.equal(await count(group),0);
 assert.equal(await count(off),0);
 const studio=await context.newPage();studio.on('pageerror',e=>errors.push(e.message));await studio.goto(base);
 await studio.locator('#edit-wall').click();await studio.locator('#wall-preview[data-preview-ready=true]').waitFor();
 await studio.locator('#search-options').fill('Commands and channel events');
 const field=studio.locator('#opt-wallTriggerRules');await field.fill(rules);await field.dispatchEvent('change');
 const url=new URL(await studio.locator('#wall-url').evaluate(e=>e.href));
 assert.match(url.searchParams.get('wallTriggers'),/cheer >= 500 -> confetti cd:20s sound:arcade 2s/);
 await studio.getByRole('button',{name:'Test channel event',exact:true}).click();
 const preview=studio.frameLocator('#wall-preview');
 await preview.locator('#overlay-root[data-trigger-effect=confetti]').waitFor();
 assert.equal(await preview.locator('body').evaluate(()=>window.soundProbe.length),0);
 // Per-view inspector builder uses the same parser and silent isolated preview.
 await studio.locator('#edit-chat').click();
 await studio.locator('#search-options').fill('Commands and channel events');
 const chatRaw=studio.locator('#opt-chatTriggerRules');
 const chatRow=studio.locator('[data-option-key=chatTriggerRules]');
 const oldChatUrl=await studio.locator('#chat-url').evaluate(e=>e.href);
 await chatRaw.fill('raid -> pulse chime:laser');await chatRaw.dispatchEvent('change');
 assert.match(await chatRow.locator('.trigger-rules-report[data-invalid]').textContent(),/Line 1: unknown chime "laser"/);
 assert.equal(await studio.locator('#chat-url').evaluate(e=>e.href),oldChatUrl);
 await chatRaw.fill('');await chatRaw.dispatchEvent('change');
 await chatRow.locator('.inspector-rule-builder > summary').click();
 await studio.locator('#chat-rule-event').selectOption('command');
 await studio.locator('#chat-rule-identifier').fill('paper');
 await studio.locator('#chat-rule-effect').selectOption('style:paper');
 await studio.locator('#chat-rule-access').selectOption('subs');
 await studio.locator('#chat-rule-cooldown').fill('600');
 await studio.locator('#chat-rule-sound').selectOption('fanfare');
 await studio.locator('#chat-preview[data-preview-ready=true]').waitFor();
 await studio.locator('#chat-rule-test').click();
 const chatAudition=studio.frameLocator('#chat-preview');
 await chatAudition.locator('#overlay-root[data-trigger-effect=morph]').waitFor();
 assert.equal(await chatAudition.locator('body').evaluate(()=>window.soundProbe.length),0);
 await studio.locator('#chat-rule-save').click();
 const chatLink=new URL(await studio.locator('#chat-url').evaluate(e=>e.href));
 assert.equal(chatLink.searchParams.get('chatTriggers'),'!paper -> style:paper @subs cd:600s sound:fanfare 6s');
 assert.equal(await studio.locator('#chat-rule-preview-frame').count(),0);
 await chatAudition.locator('#overlay-root[data-trigger-effect=morph]').waitFor({state:'detached'});
 assert.deepEqual(errors,[]);
 console.log('PASS: Chat visual rule builder, invalid draft retained, source URL round trip and silent style audition');
 console.log({belowThresholdRejected:true,standaloneSoundCount:await count(wall),coordinatedWallSilent:true,eventsOwnedCommandSound:await count(events)-before,vipGate:true,customCooldown:true,studioThresholdPreview:true,previewSilent:true,urlRoundTrip:true});
}finally{await browser?.close();for(const ws of wss.clients)ws.terminate();wss.close();await server.close();}
