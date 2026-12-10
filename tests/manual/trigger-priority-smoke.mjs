// Real source pages, real WebSocket live input, real BroadcastChannel. No accounts.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
import {WebSocketServer} from 'ws';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-trigger-priority',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error',plugins:[{name:'cue-fixture',configureServer(s){s.middlewares.use('/api/live/status',(_req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({service:'overlay-kit-live',mode:'local',platform:'twitch',websocketPath:'/live'}));});}}]});
const wss=new WebSocketServer({noServer:true});
server.httpServer.on('upgrade',(req,socket,head)=>{if(req.url==='/live')wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));});
const status={channel:'garden',platform:'twitch',state:'connected',emotes:'ready',badges:'ready',error:null};
let browser;
const send=packet=>{for(const ws of wss.clients)ws.send(JSON.stringify(packet));};
wss.on('connection',ws=>{ws.send(JSON.stringify({type:'status',status}));});
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const context=await browser.newContext(),errors=[];
 await context.addInitScript(()=>{
  const BC=window.BroadcastChannel;
  window.cues=[];
  window.BroadcastChannel=class extends BC{constructor(name){super(name);if(name.startsWith('overlay-kit-cue-v1:'))this.addEventListener('message',e=>window.cues.push(e.data));}};
 });
 const base=server.resolvedUrls.local[0];
 const page=async(view,query)=>{
  const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base+view+'.html?'+query);return p;
 };
 const rules='!any -> rain @any cd:20s 6s\n!mod -> confetti @mods 3s\nraid -> palette:Synthwave84 4s\nchorus:3 -> pulse 3s';
 const wall=await page('wall','wallCueGroup=7&chorus=1&channel=garden&wallPalette=EarthBound&wallTriggers='+encodeURIComponent(rules));
 const chat=await page('chat','chatCueGroup=7&channel=garden');
 const solo=await page('wall','channel=garden&wallPalette=EarthBound&wallTriggers='+encodeURIComponent(rules));
 const off=await page('chat','chatCueGroup=8&channel=garden');
 for(let i=0;i<100&&wss.clients.size<4;i++)await new Promise(r=>setTimeout(r,30));
 assert.equal(wss.clients.size,4);
 await wall.waitForTimeout(200);
 const msg=(id,text,roles=[],name='fox')=>({id,timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'twitch:garden',user:{id:name,username:name,name,roles,badges:[]},parts:[{type:'text',text}]});
 const live=message=>send({type:'event',event:{type:'message',message}});
 const effect=async(p,value)=>p.waitForFunction(value=>document.querySelector('#overlay-root').dataset.triggerEffect===value,value,{polling:30,timeout:7000});
 const raid={schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'live'},event:{type:'raid',id:'raid1',occurredAtMs:Date.now(),receivedAtMs:Date.now()},measurements:{count:42}};
 live(msg('initial','!mod',['moderator']));
 await Promise.all([effect(wall,'confetti'),effect(chat,'spotlight'),effect(solo,'confetti')]);
 send({type:'signal',signal:raid});
 await Promise.all([wall,solo].map(p=>p.locator('body[data-colorway=Synthwave84]').waitFor({state:'attached'})));
 await chat.waitForFunction(()=>window.cues.some(c=>c.kind==='event'&&c.priority===3),null,{polling:30});
 await chat.locator('.overlay-trigger-scene').evaluate(el=>{window.protectedCue=el;});
 for(let i=0;i<12;i++)live(msg('spam'+i,'!any',[], 'viewer'+i));
 live(msg('blocked-mod','!mod',['moderator']));
 for(let i=0;i<3;i++)live({...msg('chorus'+i,'',[],'chant'+i),parts:[{type:'emote',emote:{id:'heart',code:'Heart',url:'/assets/heart.svg',overlays:[],modifiers:[]}}]});
 await wall.waitForTimeout(250);
 assert.equal(await wall.locator('body').getAttribute('data-colorway'),'Synthwave84');
 assert.equal(await solo.locator('body').getAttribute('data-colorway'),'Synthwave84');
 assert.equal(await chat.evaluate(()=>window.cues.length),2);
 assert.equal(await chat.locator('.overlay-trigger-scene').evaluate(el=>el===window.protectedCue),true);
 assert.equal(await off.locator('#overlay-root').getAttribute('data-trigger-effect'),null);
 // Both local and coordinated leases expire, not restarted by rejected commands.
 await Promise.all([wall,solo].map(p=>p.locator('body[data-colorway=EarthBound]').waitFor({state:'attached',timeout:6000})));
 await effect(chat,undefined);
 live(msg('spam0','!any'));await wall.waitForTimeout(100);assert.equal(await wall.locator('#overlay-root').getAttribute('data-trigger-effect'),null);
 live(msg('fresh','!any'));await Promise.all([effect(wall,'rain'),effect(solo,'rain'),effect(chat,'spotlight')]);
 assert.equal(await chat.evaluate(()=>window.cues.at(-1).priority),1);
 live(msg('staff','!mod',['moderator']));await Promise.all([effect(wall,'confetti'),effect(solo,'confetti')]);
 await chat.waitForFunction(()=>window.cues.at(-1).id==='command:staff',null,{polling:30});
 assert.equal(await chat.evaluate(()=>window.cues.at(-1).priority),2);
 assert.deepEqual(errors,[]);
 console.log({providerPriorityProtected:true,standaloneAndCoordinated:true,blockedCommandsAndLegacyChorusNotPublished:true,unchangedFollowerScene:true,originalDeadlineRestored:true,rejectedInputDedup:true,noBlockedCooldown:true,staffPreemptsOpen:true,groupIsolation:true});
}finally{await browser?.close();for(const ws of wss.clients)ws.terminate();wss.close();await server.close();}
