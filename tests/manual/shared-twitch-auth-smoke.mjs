// Actual Pages worker and mixer, synthetic Twitch authorization and upstream fixture.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,readdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(import.meta.dirname,'../../../neural-field-notes/node_modules/playwright/index.mjs')).href);
const root=resolve(import.meta.dirname,'../../dist-pages'),prefix='/overlay-kit/';
const workerName=(await readdir(resolve(root,'assets'))).find(n=>n.startsWith('shared-browser-worker-')&&n.endsWith('.js'));
assert.ok(workerName);
const token='synthetic-fixture-token',replacement='replacement-fixture-token';
let workerLoads=0;
const requests=[],sockets=[];
const fixture=await readFile(resolve(import.meta.dirname,'twitch-auth-worker-fixture.js'));
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/socket'){let body='';for await(const chunk of req)body+=chunk;sockets.push(JSON.parse(body));res.writeHead(204);res.end();return;}
  if(path.startsWith('/fixture/')){
   const auth=req.headers.authorization,correct=auth==='OAuth '+token||auth==='Bearer '+token||auth==='OAuth '+replacement||auth==='Bearer '+replacement;
   const request={path,correct,leak:req.url.includes(token)||req.url.includes(replacement)};requests.push(request);
   res.setHeader('Content-Type','application/json');
   if(!correct){res.writeHead(401);res.end('{}');return;}
   if(path.endsWith('/validate')){res.end(JSON.stringify({client_id:'public-client',user_id:'10',login:'garden',scopes:['user:read:chat','channel:read:polls','channel:read:redemptions','moderator:read:chat_messages','bits:read'],expires_in:7200}));return;}
   if(path.endsWith('/eventsub/subscriptions')&&req.method==='POST'){let body='';for await(const chunk of req)body+=chunk;const row=JSON.parse(body);request.subscription=row;res.writeHead(202);res.end(JSON.stringify({data:[{...row,id:'sub-'+row.type,status:'enabled'}]}));return;}
   if(path.endsWith('/chat/pins')){
    const q=new URL(req.url,'http://localhost').searchParams;
    assert.equal(q.get('broadcaster_id'),'10');assert.equal(q.get('moderator_id'),'10');
    res.end(JSON.stringify({data:[{message_id:'pin1',broadcaster_id:'10',sender_user_id:'20',sender_user_login:'viewer',pinned_by_user_login:'garden',message:{text:'Pinned fixture',fragments:[]},ends_at:null}]}));return;
   }
   if(path.endsWith('/polls')){res.end(JSON.stringify({data:[{id:'p1',status:'ACTIVE',title:'Choose',choices:[{id:'a',title:'Left',votes:4}],started_at:new Date().toISOString(),duration:120}]}));return;}
   if(path.endsWith('/custom_power_ups')){res.end(JSON.stringify({data:[{broadcaster_id:'10',id:'power1',title:'Spark',bits:250,is_enabled:true,is_paused:true,is_in_stock:true}]}));return;}
   if(path.endsWith('/custom_rewards')){res.end(JSON.stringify({data:[{id:'r1',title:'Song',cost:5,is_enabled:true}]}));return;}
   res.end(JSON.stringify({data:[],pagination:{}}));return;
  }
  if(!path.startsWith(prefix))throw Error('not found');
  if(path===prefix+'probe.html'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Worker test</title>');return;}
  const file=resolve(root,path.slice(prefix.length));
  if(!file.startsWith(root+'/'))throw Error('not found');
  let body=await readFile(file);
  if(file.endsWith(workerName)){workerLoads++;body=Buffer.concat([fixture,body]);}
  res.setHeader('Content-Type',{'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'}[extname(file)]??'application/octet-stream');res.end(body);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext(),errors=[];
 const open=async(auth)=>{
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+prefix+'probe.html');
  await p.evaluate(({workerPath,auth})=>{
   window.packets=[];window.worker=new SharedWorker(workerPath,{type:'module',name:'overlay-kit-public-chat-v1'});
   window.worker.port.onmessage=({data})=>window.packets.push(data);window.worker.port.start();
   window.worker.port.postMessage({type:'subscribe',source:{platform:'twitch',channel:'garden'},...(auth?{twitchAuthorization:{clientId:'public-client',accessToken:auth}}:{})});
  },{workerPath:prefix+'assets/'+workerName,auth});
  return p;
 };
 if(process.argv.includes('--unconfigured')){
  const denied=await open(token);await denied.waitForFunction(()=>window.packets.some(m=>m.type==='error'));
  assert.equal(sockets.filter(s=>s.auth).length,0);
  const setup=await ctx.newPage();await setup.goto(origin+prefix+'twitch-setup.html');
  await setup.getByText('Browser authorization is not configured for this build. Anonymous chat remains available.',{exact:true}).waitFor();
  assert.equal(await setup.locator('#twitch-action').isVisible(),false);
  console.log('PASS: unconfigured build rejects authenticated worker ports and hides sign-in');
 }else{
 const a=await open(token);
 const catalog=p=>p.waitForFunction(()=>window.packets.some(m=>m.packet?.value?.event?.type==='reward-catalog'));
 const poll=p=>p.waitForFunction(()=>window.packets.some(m=>m.packet?.value?.engagement?.title==='Choose'));
 await poll(a);await catalog(a);
 await a.waitForFunction(()=>window.packets.some(m=>m.packet?.value?.pin?.text==='Pinned fixture'));
 const b=await open(token);await poll(b);await catalog(b);
 await b.waitForFunction(()=>window.packets.some(m=>m.packet?.value?.pin?.text==='Pinned fixture'));
 await b.waitForFunction(()=>window.packets.some(m=>m.packet?.value?.reward?.id==='power1'&&m.packet.value.reward.bitsCost===250&&m.packet.value.reward.paused===true&&!m.packet.value.measurements));
 assert.equal(requests.filter(r=>r.path.endsWith('/custom_power_ups')).length,1);
 assert.equal(requests.filter(r=>r.path.endsWith('/chat/pins')).length,1);

 const pub=await open();await pub.waitForFunction(()=>window.packets.some(m=>m.type==='ready'));
 const conflict=await open(replacement);await conflict.waitForFunction(()=>window.packets.some(m=>m.type==='error'));
 assert.equal(workerLoads,1);assert.equal(sockets.filter(s=>s.auth&&s.action==='open').length,1);
 assert.equal(sockets.filter(s=>!s.auth&&s.action==='open').length,1);
 const packetState=await b.evaluate(()=>window.packets);
 assert.ok(packetState.some(m=>m.packet?.value?.reward?.id==='r1'&&m.packet.value.source.origin==='replay'));
 assert.ok(!JSON.stringify(packetState).includes(token));
 assert.equal(await pub.evaluate(()=>window.packets.some(m=>m.packet?.value?.engagement||m.packet?.value?.reward||m.packet?.value?.pin)),false);
 const subs=requests.filter(r=>r.subscription).map(r=>r.subscription);
 assert.ok(subs.some(s=>s.type==='channel.poll.progress'));assert.ok(subs.every(s=>s.transport.session_id===subs[0].transport.session_id));
 // Close one explicit subscriber while keeping the second alive.
 await a.evaluate(()=>window.worker.port.postMessage({type:'dispose'}));await a.close();
 await b.evaluate(()=>{const c=new BroadcastChannel('twitch-auth-smoke');c.postMessage({type:'poll',id:'new'});c.close();});
 await b.waitForFunction(()=>window.packets.some(m=>m.packet?.value?.engagement?.title==='Updated'));
 assert.equal(sockets.filter(s=>s.auth&&s.action==='close').length,0);
 const c=await open(token);await catalog(c);
 await b.evaluate(()=>window.worker.port.postMessage({type:'revoke'}));
 await Promise.all([b,c].map(p=>p.waitForFunction(()=>window.packets.some(m=>m.type==='revoked'))));
 await pub.evaluate(()=>window.worker.port.postMessage({type:'renew'}));
 await pub.waitForFunction(()=>window.packets.some(m=>m.type==='renewed'));
 const fresh=await open(replacement);await poll(fresh);
 assert.equal(sockets.filter(s=>s.auth&&s.action==='open').length,2);
 assert.equal(sockets.filter(s=>s.auth&&s.action==='close').length,1);
 assert.ok(requests.every(r=>r.correct&&!r.leak));
 assert.deepEqual(errors,[]);
 if(process.argv.includes('--account')){
  await ctx.close();
  // The real configured setup and overlay documents, not a private protocol probe.
  const accountContext=await browser.newContext();
  await accountContext.route('https://id.twitch.tv/oauth2/authorize?**',route=>{
   const u=new URL(route.request().url());
   assert.equal(u.searchParams.get('client_id'),'public-client');
   assert.equal(u.searchParams.get('response_type'),'token');
   assert.ok(u.searchParams.get('scope').split(' ').includes('moderator:read:chat_messages'));
   assert.equal(u.searchParams.get('redirect_uri'),origin+prefix+'twitch-setup.html');
   const dest=new URL(u.searchParams.get('redirect_uri'));
   dest.hash=new URLSearchParams({state:u.searchParams.get('state'),access_token:token,token_type:'bearer'}).toString();
   return route.fulfill({status:302,headers:{location:dest.href}});
  });
  await accountContext.route('https://id.twitch.tv/oauth2/validate',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({client_id:'public-client',user_id:'10',login:'garden',scopes:['user:read:chat','channel:read:polls','channel:read:redemptions','moderator:read:chat_messages','bits:read'],expires_in:7200}),headers:{'access-control-allow-origin':'*'}}));
  let remoteRevocations=0;
  await accountContext.route('https://id.twitch.tv/oauth2/revoke',route=>{assert.equal(new URLSearchParams(route.request().postData()).get('token'),token);remoteRevocations++;return route.fulfill({status:200,body:'',headers:{'access-control-allow-origin':'*'}});});
  const setup=await accountContext.newPage();setup.on('pageerror',e=>errors.push(e.message));
  const editor=await accountContext.newPage();editor.on('pageerror',e=>errors.push(e.message));
  await editor.goto(origin+prefix+'index.html');
  await editor.locator('#open-accounts').click();
  await editor.getByRole('link',{name:'Sign in with Twitch'}).click();
  await editor.waitForURL('**/twitch-setup.html');
  await editor.getByRole('button',{name:'Sign in with Twitch'}).click();
  await editor.getByText('Authorized. Return to your normal overlay URL.',{exact:true}).waitFor();
  assert.equal(new URL(editor.url()).hash,'');
  await setup.goto(origin+prefix+'twitch-setup.html');
  await setup.getByRole('button',{name:'Sign out'}).waitFor();
  const before=sockets.filter(s=>s.auth&&s.action==='open').length;
  const openEvents=async()=>{const p=await accountContext.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+prefix+'events.html?source=twitch:garden&poll=1&pinnedMessage=1');await p.locator('.overlay-engagement-card').getByText('Left · 4 votes',{exact:true}).waitFor();await p.locator('.overlay-pin-text').getByText('Pinned fixture',{exact:true}).waitFor();return p;};
  const one=await openEvents(),two=await openEvents();
  assert.equal(sockets.filter(s=>s.auth&&s.action==='open').length,before+1);
  assert.ok(!one.url().includes(token)&&!two.url().includes(token));
  await editor.goto(origin+prefix+'index.html');
  await editor.locator('#live-platform').selectOption('twitch',{force:true});
  await editor.locator('#live-channel').fill('garden');
  await editor.locator('#live-preview-enabled').check();await editor.locator('#live-toggle').click();
  await editor.waitForFunction(()=>document.querySelector('#live-status')?.textContent?.includes('twitch garden: connected'));
  await editor.locator('#edit-chat').click();
  await editor.locator('#search-options').fill('Commands and channel events');
  const powerOption=editor.locator('#reward-picker-chat option[value=power1]');
  for(let i=0;i<20&&!(await powerOption.count());i++){await editor.locator('#reward-load-chat').click();await editor.waitForTimeout(100);}
  await powerOption.waitFor({state:'attached'});
  assert.match(await powerOption.textContent(),/Spark.*Power-up.*250 Bits.*paused/);
  await editor.locator('#reward-picker-chat').selectOption('power1');
  await editor.locator('#reward-effect-chat').selectOption('pulse');
  await editor.locator('#reward-add-chat').click();
  assert.match(await editor.locator('#opt-chatTriggerRules').inputValue(),/reward-redemption:power1 -> pulse/);

  await one.evaluate(()=>{const c=new BroadcastChannel('twitch-auth-smoke');c.postMessage({type:'delete-pin'});c.close();});
  await Promise.all([one,two].map(p=>p.locator('.overlay-pin-card').waitFor({state:'detached'})));
  await setup.getByRole('button',{name:'Sign out'}).click();
  await setup.getByText('Signed out.',{exact:true}).waitFor();
  await Promise.all([one,two].map(p=>p.locator('.overlay-engagement-card').waitFor({state:'detached'})));
  assert.equal(remoteRevocations,1);
  assert.equal(await one.locator('.overlay-pin-card').count(),0);assert.equal(await two.locator('.overlay-pin-card').count(),0);
  assert.equal(await one.evaluate(()=>localStorage.getItem('overlay-kit-twitch-account-v1')),null);
  assert.deepEqual(errors,[]);
  await accountContext.close();
  console.log('PASS: configured Accounts sign-in, redirect state, fragment scrub, ordinary Events URLs share authenticated pin and poll state, deletion clears both pin widgets, cross-document sign-out and remote revocation (provider fixtures)');
 }
 console.log('PASS: actual Pages worker, one authenticated session for multiple ports, late poll/reward/pin replay, public isolation, credential conflict, surviving subscriber, scoped revocation and replacement');
 }
}finally{await browser?.close();server.close();}
