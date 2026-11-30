import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(import.meta.dirname,'../../../neural-field-notes/node_modules/playwright/index.mjs')).href);
const root=resolve(import.meta.dirname,'../../dist-pages'),prefix='/overlay-kit/';
let workerLoads=0;
// Test-only prelude for the built worker: substitute upstream HTTP/socket
// boundaries, not the actual adapter, mixer, worker protocol or renderer.
function upstreamFixture(){
 const control=new BroadcastChannel('overlay-worker-upstream-fixture');
 globalThis.fetch=async(input)=>{
  const url=String(input);
  if(url.endsWith('/chatbus/kick-public-transport.json'))return Response.json({schema:1,provider:'pusher',appKey:'fixturekey123',cluster:'us2',observedAt:new Date().toISOString()}); // gitleaks:allow — intercepted fixture only
  if(url==='https://kick.com/api/v2/channels/garden')return Response.json({id:20,slug:'garden',chatroom:{id:30},livestream:null,subscriber_badges:[]});
  return Response.json({}, {status:404});
 };
 globalThis.WebSocket=class{
  constructor(){
   this.readyState=1;
   this.listener=({data})=>{
    if(data.type==='disconnect')this.close();
    else if(data.type==='native')this.deliver(data.event,'channel_20',data.value);
   };
   control.addEventListener('message',this.listener);
   queueMicrotask(()=>{this.onopen?.();this.deliver('pusher:connection_established',undefined,{});});
  }
  deliver(event,channel,value){this.onmessage?.({data:JSON.stringify({event,channel,data:JSON.stringify(value)})});}
  send(raw){
   const m=JSON.parse(raw);
   if(m.event==='pusher:subscribe')queueMicrotask(()=>this.deliver('pusher_internal:subscription_succeeded',m.data.channel,{}));
  }
  close(){if(this.readyState===3)return;this.readyState=3;control.removeEventListener('message',this.listener);this.onclose?.();}
 };
}
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(!path.startsWith(prefix))throw Error('not found');
  const file=resolve(root,path.slice(prefix.length)||'index.html');
  if(!file.startsWith(root+'/'))throw Error('not found');
  let body=await readFile(file);
  if(file.includes('shared-browser-worker')){
   workerLoads++;
   body=Buffer.concat([Buffer.from('('+upstreamFixture.toString()+')();\n'),body]);
  }
  const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain'}[extname(file)];
  res.writeHead(200,{'Content-Type':mime??'application/octet-stream'});res.end(body);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext(),errors=[];
 const url='http://127.0.0.1:'+server.address().port+prefix+'events.html?source=kick:garden&poll=1&pinnedMessage=1&streamStatus=1';
 const open=async()=>{const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(url);return p;};
 const a=await open();
 await a.locator('.overlay-stream-card').getByText('Offline',{exact:true}).waitFor();
 const send=(data)=>a.evaluate(data=>{const c=new BroadcastChannel('overlay-worker-upstream-fixture');c.postMessage(data);c.close();},data);
 const native=(event,value)=>send({type:'native',event,value});
 await native('App\\Events\\PollUpdateEvent',{poll:{title:'Choose a path',remaining:120,options:[{id:0,label:'Left',votes:7},{id:1,label:'Right',votes:2}]}});
 await native('PinnedMessageCreatedEvent',{message:{id:'pin-1',chatroom_id:30,content:'Important notice',created_at:new Date().toISOString(),sender:{id:7,username:'fox'}},duration:120});
 await native('App\\Events\\StreamerIsLive',{livestream:{id:101,channel_id:20,session_title:'Night stream'}});
 const verify=async p=>{
  await p.locator('.overlay-engagement-card').getByText('Left · 7 votes',{exact:true}).waitFor();
  await p.locator('.overlay-pin-card').getByText('Important notice',{exact:true}).waitFor();
  await p.locator('.overlay-stream-card').getByText('Night stream',{exact:true}).waitFor();
 };
 await verify(a);
 // A late editor should inherit the definition, never the old redemption.
 await native('RewardRedeemedEvent',{reward_id:'Reward-AbC',reward_title:'Thunder',user_id:7,channel_id:20,username:'fox',user_input:'private fixture input'});
 await a.waitForTimeout(100);
 const editor=await ctx.newPage();editor.on('pageerror',e=>errors.push(e.message));
 await editor.goto('http://127.0.0.1:'+server.address().port+prefix);
 await editor.waitForFunction(()=>document.querySelector('#live-status')?.textContent?.includes('Browser-direct'));
 await editor.locator('#live-platform').selectOption('kick',{force:true});
 await editor.locator('#live-channel').fill('garden');await editor.locator('#live-preview-enabled').check();await editor.locator('#live-toggle').click();
 await editor.waitForFunction(()=>document.querySelector('#live-status')?.textContent?.includes('kick garden: connected'));
 await editor.locator('#edit-chat').click();await editor.locator('#search-options').fill('Commands and channel events');
 await editor.locator('#reward-load-chat').click();
 const option=editor.locator('#reward-picker-chat option[value="Reward-AbC"]');
 await option.waitFor({state:'attached'});assert.match(await option.textContent(),/Kick \(observed\).*Thunder/);
 await editor.locator('#reward-picker-chat').selectOption('Reward-AbC');await editor.locator('#reward-effect-chat').selectOption('pulse');await editor.locator('#reward-add-chat').click();
 assert.match(await editor.locator('#opt-chatTriggerRules').inputValue(),/reward-redemption:Reward-AbC -> pulse 5s/);
 await editor.close();
 const b=await open();await verify(b);assert.equal(workerLoads,1);
 assert.equal(await b.locator('.overlay-event-message').count(),0);
 await native('PinnedMessageDeletedEvent',[]);
 await Promise.all([a,b].map(p=>p.locator('.overlay-pin-card').waitFor({state:'detached'})));
 const c=await open();
 await c.locator('.overlay-engagement-card').getByText('Left · 7 votes',{exact:true}).waitFor();
 assert.equal(await c.locator('.overlay-pin-card').count(),0);
 await send({type:'disconnect'});
 await Promise.all([a,b,c].map(p=>p.locator('.overlay-engagement-card[data-kind=poll]').waitFor({state:'detached'})));
 const d=await open();
 await d.locator('.overlay-stream-card').waitFor();
 assert.equal(await d.locator('.overlay-engagement-card[data-kind=poll]').count(),0);
 assert.equal(await d.locator('.overlay-pin-card').count(),0);
 assert.equal(workerLoads,1);assert.deepEqual(errors,[]);
 console.log('PASS: built shared worker with upstream fixtures hydrates late Events pages, removes pins, invalidates poll on interruption, no replay alerts, one worker');
}finally{await browser?.close();server.close();}
