import assert from 'node:assert/strict';
import {resolve,extname} from 'node:path';
import {existsSync,statSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const origin='https://myrqyry.github.io',prefix='/overlay-kit/',dist=resolve(root,'dist-pages');
const browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),errors=[],relay=[],missing=[],sockets=[];
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin===origin&&u.pathname.startsWith(prefix)){
   const path=resolve(dist,u.pathname.slice(prefix.length)||'index.html');
   if(!path.startsWith(dist+'/')||!existsSync(path)||!statSync(path).isFile()){missing.push(u.pathname);return r.fulfill({status:404,body:'missing'});}
   return r.fulfill({path,contentType:{'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain'}[extname(path)]});
  }
  if(u.origin===origin&&u.pathname.startsWith('/api/')){relay.push(u.pathname);return r.fulfill({status:404,body:'no relay'});}
  const headers={'access-control-allow-origin':'*','content-type':'application/json'};
  if(u.href==='https://myrqyry.github.io/chatbus/kick-public-transport.json')return r.fulfill({headers,json:{schema:1,provider:'pusher',appKey:'fixturekey123',cluster:'us2',observedAt:new Date().toISOString()}}); // gitleaks:allow — synthetic key for intercepted fixture socket only.
  if(u.href==='https://kick.com/api/v2/channels/garden')return r.fulfill({headers,json:{id:20,slug:'garden',chatroom:{id:30},livestream:null,subscriber_badges:[]}});
  return r.fulfill({status:404,headers,json:{}});
 });
 await ctx.routeWebSocket(/wss:\/\/ws-us2\.pusher\.com\/app\/fixturekey123/,ws=>{
  sockets.push(ws);
  ws.onMessage(raw=>{
   const message=JSON.parse(String(raw));
   if(message.event==='pusher:subscribe')ws.send(JSON.stringify({event:'pusher_internal:subscription_succeeded',channel:message.data.channel,data:'{}'}));
  });
  ws.send(JSON.stringify({event:'pusher:connection_established',data:'{}'}));
 });
 const editor=await ctx.newPage();editor.on('pageerror',e=>errors.push(e.message));
 await editor.goto(origin+prefix+'?sharedChat=0');
 await editor.waitForFunction(()=>document.querySelector('#live-status')?.textContent?.includes('Browser-direct'));
 await editor.locator('#live-platform').selectOption('kick',{force:true});
 await editor.locator('#live-channel').fill('garden');await editor.locator('#live-preview-enabled').check();await editor.locator('#live-toggle').click();
 await editor.waitForFunction(()=>document.querySelector('#live-status')?.textContent?.includes('kick garden: connected'));
 assert.equal(sockets.length,1);
 await editor.locator('#edit-chat').click();await editor.locator('#search-options').fill('Commands and channel events');
 await editor.locator('#reward-load-chat').click();
 await editor.getByText('No observed rewards yet.',{exact:false}).waitFor();
 const redeem=(id,title)=>sockets[0].send(JSON.stringify({event:'RewardRedeemedEvent',channel:'channel_20',data:JSON.stringify({reward_id:id,reward_title:title,user_id:7,channel_id:20,username:'fox',user_input:'Make it glow!'})}));
 redeem('Reward-AbC','Thunder');
 // Wait for the real native normalization and picker, not a test-only editor injection.
 await editor.waitForTimeout(100);
 await editor.locator('#reward-load-chat').click();
 const option=editor.locator('#reward-picker-chat option[value="Reward-AbC"]');
 await option.waitFor({state:'attached'});assert.match(await option.textContent(),/Kick \(observed\).*Thunder/);
 await editor.locator('#reward-picker-chat').selectOption('Reward-AbC');await editor.locator('#reward-effect-chat').selectOption('pulse');await editor.locator('#reward-add-chat').click();
 assert.match(await editor.locator('#opt-chatTriggerRules').inputValue(),/reward-redemption:Reward-AbC -> pulse 5s/);
 // The Events document has never been active; learn state from the editor socket.
 assert.equal(await editor.locator('#events-preview').getAttribute('src'),'about:blank');
 const native=(event,data)=>sockets.at(-1).send(JSON.stringify({event,channel:'channel_20',data:JSON.stringify(data)}));
 native('App\\Events\\PollUpdateEvent',{poll:{title:'Choose a path',remaining:120,options:[{id:0,label:'Left',votes:7},{id:1,label:'Right',votes:2}]}});
 native('PinnedMessageCreatedEvent',{message:{id:'pin-1',chatroom_id:30,content:'Important notice',created_at:new Date().toISOString(),sender:{id:7,username:'fox'}},duration:120});
 native('App\\Events\\StreamerIsLive',{livestream:{id:101,channel_id:20,session_title:'Night stream'}});
 await editor.locator('#edit-events').click();
 await editor.locator('#search-options').fill('widget');
 for(const key of ['eventPoll','eventPinnedMessage','eventStreamStatus']){
  await editor.locator('#opt-'+key).check({force:true});
 }
 await editor.locator('#edit-events').press('ArrowDown');
 await editor.locator('#enable-events').check({force:true});
 const eventView=editor.frameLocator('#events-preview');
 await eventView.locator('.overlay-engagement-card').getByText('Left · 7 votes',{exact:true}).waitFor();
 await eventView.locator('.overlay-pin-card').getByText('Important notice',{exact:true}).waitFor();
 await eventView.locator('.overlay-stream-card').getByText('Night stream',{exact:true}).waitFor();
 assert.equal(await eventView.locator('.overlay-event-message').count(),0);
 assert.equal(sockets.length,1);
 native('PinnedMessageDeletedEvent',[]);
 await eventView.locator('.overlay-pin-card').waitFor({state:'detached'});
 await editor.locator('#edit-events').press('ArrowDown');
 await editor.locator('#enable-events').uncheck({force:true});
 await editor.locator('#edit-events').press('ArrowDown');
 await editor.locator('#enable-events').check({force:true});
 await eventView.locator('.overlay-engagement-card').getByText('Left · 7 votes',{exact:true}).waitFor();
 assert.equal(await eventView.locator('.overlay-pin-card').count(),0);
 assert.equal(sockets.length,1);
 native('PinnedMessageCreatedEvent',{message:{id:'pin-2',chatroom_id:30,content:'Before interruption',created_at:new Date().toISOString(),sender:{id:7,username:'fox'}},duration:120});
 await eventView.locator('.overlay-pin-card').getByText('Before interruption',{exact:true}).waitFor();
 await sockets[0].close({code:1011,reason:'fixture interruption'});
 await editor.waitForFunction(()=>document.querySelector('#live-status')?.textContent?.includes('kick garden: reconnecting'));
 await eventView.locator('.overlay-pin-card').waitFor({state:'detached'});
 await eventView.locator('.overlay-engagement-card[data-kind=poll]').waitFor({state:'detached'});
 await eventView.locator('.overlay-stream-card').getByText('Night stream',{exact:true}).waitFor();
 assert.equal(await eventView.locator('.overlay-event-message').count(),0);
 await editor.waitForFunction(()=>document.querySelector('#live-status')?.textContent?.includes('kick garden: connected'));
 await eventView.locator('.overlay-stream-card').getByText('Offline',{exact:true}).waitFor();
 assert.equal(sockets.length,2);
 assert.equal(await eventView.locator('.overlay-pin-card').count(),0);
 assert.equal(await eventView.locator('.overlay-engagement-card[data-kind=poll]').count(),0);
 native('App\\Events\\PollUpdateEvent',{poll:{title:'Choose a path',remaining:90,options:[{id:0,label:'Left',votes:9},{id:1,label:'Right',votes:2}]}});
 await eventView.locator('.overlay-engagement-card').getByText('Left · 9 votes',{exact:true}).waitFor();
 await editor.locator('#edit-chat').click();await editor.locator('#search-options').fill('Commands and channel events');
 await editor.locator('#reward-load-chat').click();await option.waitFor({state:'attached'});
 await editor.locator('#live-toggle').click();await editor.locator('#reward-load-chat').click();
 await option.waitFor({state:'detached'});assert.equal(await editor.locator('#reward-add-chat').isDisabled(),true);
 assert.deepEqual(relay,[]);assert.deepEqual(missing,[]);assert.deepEqual(errors,[]);
 console.log('PASS: browser-only native reward normalization, observed picker, rule creation, late widget hydration, interruption recovery, source removal; zero relay requests (provider fixtures)');
}finally{await browser.close();}
