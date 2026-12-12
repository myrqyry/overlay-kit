import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {WebSocketServer,type WebSocket} from 'ws';
import {createLiveServer} from '../../server/http';
import {readLocalStreamerbotConfig} from '../../server/streamerbot-source';

const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const upstream=new WebSocketServer({host:'127.0.0.1',port:0});
await once(upstream,'listening');
const address=upstream.address();
if(!address||typeof address==='string')throw Error('missing port');
const videoId='AbCdEfGhI12',channelId='UC1234567890123456789012',password='browser-fixture-only';
const hash=(s:string)=>createHash('sha256').update(s).digest('base64');
let peer:WebSocket|undefined;
upstream.on('connection',ws=>{
 peer=ws;
 const info={name:'fixture',version:'1.0.7',source:'websocketServer'};
 ws.on('message',raw=>{
  const req=JSON.parse(String(raw));
  const reply=(data:object,status='ok')=>ws.send(JSON.stringify({id:req.id,status,...data}));
  if(req.request==='Authenticate')reply({},req.authentication===hash(hash(password+'salt')+'challenge')?'ok':'error');
  else if(req.request==='GetInfo')reply({info});
  else if(req.request==='GetEvents')reply({events:{}});
  else if(req.request==='GetBroadcaster')reply({platforms:{youtube:{broadcastUserName:'Fixture Channel',broadcastUserId:channelId}},connected:['youtube'],disconnected:[]});
  else if(req.request==='Subscribe')reply({events:req.events});
  else reply({},'error');
 });
 ws.send(JSON.stringify({request:'Hello',info,authentication:{salt:'salt',challenge:'challenge'}}));
});
let server:Awaited<ReturnType<typeof createLiveServer>>|undefined,browser:any;
try{
 const streamerbot=readLocalStreamerbotConfig({OVERLAY_STREAMERBOT_CONFIG:JSON.stringify({
  platform:'youtube',channelName:'Fixture Channel',videoId,channelId,password,url:'ws://127.0.0.1:'+address.port,
 })});
 server=await createLiveServer({port:0,root:resolve(root,'dist-demo'),restore:false,streamerbot});
 const origin=server.address;
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:760,height:420},serviceWorkers:'block'});
 const errors:string[]=[];
 page.on('pageerror',(error:Error)=>errors.push(error.message));
 await page.route('**/*',(r:any)=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 await page.goto(origin+'/chat.html?platform=youtube&channel='+videoId+'&ttl=120&enter=none');
 await page.waitForFunction(async()=>{const s=await fetch('/api/live/status').then(r=>r.json());return s.clients>=1;});
 const post=(route:string,body:object)=>fetch(origin+'/api/live/'+route,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await post('connect',{platform:'youtube',channel:videoId})).status,200);
 await page.waitForFunction(async()=>{const s=await fetch('/api/live/status').then(r=>r.json());return s.status.state==='connected';});
 assert.equal(upstream.clients.size,1);
 const send=(id:string,isTest?:boolean,broadcastId=videoId)=>peer!.send(JSON.stringify({
  event:{source:'YouTube',type:'Message'},timeStamp:new Date().toISOString(),
  data:{eventId:id,isTest,message:'Streamer.bot browser proof',user:{id:'u1',login:'alice',name:'Alice'},
   broadcast:{id:broadcastId,channelId,liveChatId:'chat'}},
 }));
 send('wrong',false,videoId.toLowerCase());send('test',true);send('unknown');send('one',false);send('one',false);
 const row=page.locator('[data-message-id="youtube:'+videoId+':one"]');
 await row.waitFor({state:'visible',timeout:10000});
 assert.match(await row.innerText(),/Streamer.bot browser proof/);
 assert.equal(await row.count(),1);
 assert.equal(await page.locator('[data-message-id$=":wrong"],[data-message-id$=":test"],[data-message-id$=":unknown"]').count(),0);
 assert.deepEqual(errors,[]);
 await page.close();
 assert.equal(upstream.clients.size,1,'host owns feed after viewer closes');
 assert.equal((await post('disconnect',{platform:'youtube',channel:videoId})).status,200);
 for(let i=0;i<100&&upstream.clients.size;i++)await new Promise(r=>setTimeout(r,30));
 assert.equal(upstream.clients.size,0);
 console.log('Verified actual built Overlay Kit browser source, real SDK, scoped chat, provenance filtering and host-owned lifetime.');
}finally{
 await browser?.close();await server?.close();
 for(const ws of upstream.clients)ws.terminate();
 await new Promise<void>(r=>upstream.close(()=>r()));
}
