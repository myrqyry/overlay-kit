import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createStreamerbotCompatibilityServer} from '@myrqyry/chatbus/streamerbot-server';
import {parseMessageFragments,type ChatEvent} from '@myrqyry/chatbus';

const root=resolve(import.meta.dirname,'../..');
const widget=process.env.STREAMERBOT_WIDGET_DIR;
if(!widget)throw Error('Set STREAMERBOT_WIDGET_DIR to the reviewed remote-streamerbot-chat checkout');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const password='third-party-fixture-only';
const source=await readFile(resolve(widget,'chat.html'),'utf8');
const digest=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
assert.equal(digest(source),'9162a0c317f5344c38764e005cdf1cdb295432f46a3cdc1d184b6ac1eaf04815','reviewed widget source');
const marker='password: "", // fill in if you set a password in Streamer.bot';
assert.equal(source.split(marker).length,2,'expected documented password configuration');
const html=source.replace(marker,'password: '+JSON.stringify(password)+',');
const sdk=await readFile(resolve(widget,'streamerbot-client.js'));
assert.equal(digest(sdk),'ded39c045100efa01cf3f6d5ff33281e49afff663592560652f417233113951f','reviewed bundled SDK');
let connectSource='';
const http=createServer((req,res)=>{
 res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src https://static-cdn.jtvnw.net; connect-src 'self' "+connectSource+"; base-uri 'none'; form-action 'none'");
 if(req.url?.startsWith('/chat.html?')){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(html);}
 else if(req.url==='/streamerbot-client.js'){res.writeHead(200,{'content-type':'application/javascript'});res.end(sdk);}
 else if(req.url==='/notify'){res.writeHead(204);res.end();}
 else{res.writeHead(404);res.end();}
});
let browser:any,server:Awaited<ReturnType<typeof createStreamerbotCompatibilityServer>>|undefined;
try{
 await new Promise<void>((r,j)=>{http.once('error',j);http.listen(0,'127.0.0.1',r);});
 const addr=http.address();assert(addr&&typeof addr!=='string');
 const origin='http://127.0.0.1:'+addr.port;
 const room={channelName:'example',channelId:'42'};
 server=await createStreamerbotCompatibilityServer({room,password,port:0,origins:[origin]});
 connectSource=server.url;
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true});
 const page=await browser.newPage({serviceWorkers:'block'});
 const errors:string[]=[];
 page.on('pageerror',(e:Error)=>errors.push(e.message));
 page.on('console',(m:any)=>{if(['error','warning'].includes(m.type()))console.log('widget:',m.text().slice(0,200));});
 const emoteUrl='https://static-cdn.jtvnw.net/emoticons/v2/25/default/dark/3.0';
 await page.route('**/*',(r:any)=>{
  if(r.request().url().startsWith(origin+'/'))return r.continue();
  if(r.request().url()===emoteUrl)return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28"><rect width="28" height="28" fill="green"/></svg>'});
  return r.abort();
 });
 await page.goto(origin+'/chat.html?host=127.0.0.1&port='+server.port);
 await page.waitForFunction(()=>document.querySelector('#status')?.textContent==='Connected',{},{timeout:8000});
 await page.waitForTimeout(750);
 const user={platform:'twitch' as const,id:'123',username:'alice',displayName:'Alice'};
 const make=(id:string,text:string):ChatEvent=>{
  const message={...room,platform:'twitch' as const,id,user,text,timestamp:Date.now(),fragments:parseMessageFragments(text,{nativeEmotes:text.endsWith('Kappa')?[{id:'25',start:text.length-5,end:text.length-1,provider:'twitch'}]:[]})};
  return {...message,type:'message',origin:'live',message};
 };
 server.publish({...make('replay','replay'),origin:'replay'});
 server.publish(make('one','widget proof Kappa'));server.publish(make('one','widget proof Kappa'));
 const row=page.locator('#chat-twitch #one');
 await row.waitFor({state:'visible',timeout:8000});
 assert.match(await row.innerText(),/widget proof/);
 assert.equal(await row.count(),1);
 assert.equal(await page.locator('#replay').count(),0);
 await row.locator('img[src="'+emoteUrl+'"]').waitFor({state:'visible',timeout:4000});
 assert.equal(await row.locator('img[src="'+emoteUrl+'"]').evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0),true);
 server.publish({...make('one',''),type:'message-delete',message:undefined,data:{messageId:'one',targetUsername:'alice',targetUserId:'123'}});
 await row.waitFor({state:'detached',timeout:4000});
 server.publish(make('ban-one','second proof'));
 const second=page.locator('#chat-twitch #ban-one');
 await second.waitFor({state:'visible',timeout:4000});
 server.publish({...make('ban-event',''),type:'user-ban',message:undefined,data:{reason:'fixture'}});
 await second.waitFor({state:'detached',timeout:4000});
 const alert=(id:string,type:ChatEvent['type'],data:Record<string,unknown>):ChatEvent=>({...make(id,''),type,message:undefined,data});
 const alerts=[
  alert('sub','subscription',{subscriptionPhase:'start',tier:'1000',durationMonths:1}),
  alert('resub','subscription',{subscriptionPhase:'resub',tier:'2000',durationMonths:2,months:8}),
  alert('gift','gift-subscription',{tier:'1000',durationMonths:1,recipientUserId:'456',recipientUsername:'bob'}),
  alert('raid','raid',{viewers:42}),
  alert('cheer','cheer',{bits:150}),
  alert('reward','reward-redemption',{redemptionId:'r1',reward:{id:'reward',title:'Song',cost:100},redeemedAt:new Date().toISOString(),status:'unfulfilled'}),
 ];
 for(const e of alerts)server.publish(e);
 await page.waitForFunction(()=>document.querySelectorAll('#events-track .event-pill').length===6,{},{timeout:4000});
 assert.equal(errors.length,0,errors.join(' | '));
 const pills=await page.locator('#events-track .event-pill').allTextContents();
 assert.equal(pills.length,6);
 for(const expected of ['Tier 1 Sub for 1 months','Tier 2 ReSub for 2 months','Tier 1 to bob','with 42 viewers','150','Song']){
   assert(pills.some((p:string)=>p.includes(expected)), 'missing alert: '+expected+'; '+pills.join(' | '));
 }

 console.log('PASS independent remote-streamerbot-chat: authentication, native chat, inline emote, dedupe, replay filtering, deletion, ban removal and six Twitch alert types.');
 await page.close();await server.close();
 const openRoom=async(room:Parameters<typeof createStreamerbotCompatibilityServer>[0]['room'])=>{
   server=await createStreamerbotCompatibilityServer({room,password,port:0,origins:[origin]});
   connectSource=server.url;
   const p=await browser.newPage({serviceWorkers:'block'});
   p.on('pageerror',(e:Error)=>errors.push(e.message));
   await p.route('**/*',(r:any)=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   await p.goto(origin+'/chat.html?host=127.0.0.1&port='+server.port);
   await p.waitForFunction(()=>document.querySelector('#status')?.textContent==='Connected',{},{timeout:8000});
   await p.waitForTimeout(750);
   return p;
 };
 const yt={platform:'youtube' as const,channelName:'Fixture YouTube',channelId:'UC1234567890123456789012',videoId:'AbCdEfGhI12'};
 const yp=await openRoom(yt);
 const yu={platform:'youtube' as const,id:'viewer',username:'viewer',displayName:'YouTube Viewer'};
 const evidence={videoId:yt.videoId,channelId:yt.channelId,liveChatId:'verified-chat'};
 const ya=(id:string,type:ChatEvent['type'],data:object):ChatEvent=>({...yt,id,type,user:yu,timestamp:Date.now(),origin:'live',data:{...data,youtubeBroadcast:evidence}});
 const ym={...yt,id:'yt-one',user:yu,text:'YouTube proof',timestamp:Date.now(),fragments:parseMessageFragments('YouTube proof')};
 server!.publish({...ya('wrong','message',{}),message:{...ym,id:'wrong'},data:{youtubeBroadcast:{...evidence,videoId:'wrong-video'}}});
 server!.publish({...ya('yt-one','message',{}),message:ym});
 const yr=yp.locator('#chat-youtube .message');
 await yr.waitFor({state:'visible',timeout:4000});
 assert.equal(await yr.count(),1);
 assert.match(await yr.innerText(),/YouTube proof/);
 assert.equal(await yr.getAttribute('id'),'yt-one');
 server!.publish(ya('ban','user-ban',{banType:'permanent'}));
 await yr.waitFor({state:'detached',timeout:4000});
 const paid={amountMicros:'2500000',currency:'USD',amountDisplayString:'$2.50',tier:2};
 const yAlerts=[
  ya('super','donation',{kind:'super-chat',...paid,userComment:'Thanks'}),
  ya('sticker','donation',{kind:'super-sticker',...paid,superStickerMetadata:{stickerId:'sticker-1'}}),
  ya('member','subscription',{kind:'new-member',isUpgrade:false,memberLevelName:'Gold'}),
  ya('milestone','subscription',{kind:'member-milestone',memberMonth:12,memberLevelName:'Gold'}),
  ya('purchase','gift-subscription',{kind:'membership-gifting',giftMembershipsCount:5,giftMembershipsLevelName:'Gold'}),
  ya('receipt','gift-subscription',{kind:'gift-membership-received',gifterChannelId:'UCabcdefghijklmnopqrstuv',memberLevelName:'Gold'}),
 ];
 for(const e of yAlerts)server!.publish(e);
 await yp.waitForFunction(()=>document.querySelectorAll('#events-track .event-pill').length===6,{},{timeout:4000});
 const yPills=await yp.locator('#events-track .event-pill').allTextContents();
 for(const expected of ['SuperChat','SuperSticker','NewSponsor','MemberMileStone12 months','MembershipGift5 gifted','GiftMembershipReceived'])
   assert(yPills.some((p:string)=>p.includes(expected)), 'missing YouTube alert: '+expected+'; '+yPills.join(' | '));
 assert.equal(errors.length,0,errors.join(' | '));
 await yp.close();await server.close();
 console.log('PASS independent YouTube chat identity, broadcast scope, ban removal and six alert labels.');
 const kr={platform:'kick' as const,channelName:'garden',channelId:'20'};
 const kp=await openRoom(kr);
 const ku={platform:'kick' as const,id:'2',username:'fox',displayName:'Fox'};
 const ka=(id:string,type:ChatEvent['type'],data:object):ChatEvent=>({...kr,id,type,user:ku,timestamp:Date.now(),origin:'live',data:{source:'kick-webhook',...data}});
 const dates={subscribedAt:'2026-12-11T12:00:00Z',expiresAt:'2027-01-11T12:00:00Z'};
 const gifts=[{id:'3',username:'owl'},{id:'4',username:'cat'}];
 const kAlerts=[
  ka('follow','follow',{}),
  ka('sub','subscription',{...dates,subscriptionPhase:'start',durationMonths:1}),
  ka('resub','subscription',{...dates,subscriptionPhase:'resub',durationMonths:3}),
  ka('gift','gift-subscription',{...dates,subscriptionPhase:'gift',anonymous:false,count:1,recipients:gifts.slice(0,1)}),
  {...ka('mass','gift-subscription',{...dates,subscriptionPhase:'gift',anonymous:true,count:2,recipients:gifts}),user:undefined},
 ];
 for(const e of kAlerts){server!.publish(e);server!.publish(e);}
 server!.publish({...ka('public','follow',{}),data:{source:'public'}});
 await kp.waitForFunction(()=>document.querySelectorAll('#events-track .event-pill').length===5,{},{timeout:4000});
 const kPills=await kp.locator('#events-track .event-pill').allTextContents();
 for(const expected of ['Follow','Subscription1 months','Resubscription3 months','GiftSubscription1 gifted','MassGiftSubscription2 gifted'])
   assert(kPills.some((p:string)=>p.includes(expected)), 'missing Kick alert: '+expected+'; '+kPills.join(' | '));
 assert.equal(errors.length,0,errors.join(' | '));
 await kp.close();
 console.log('PASS independent Kick alert labels, duration, gift counts and deduplication.');

}finally{
 await browser?.close();await server?.close();await new Promise<void>(r=>http.close(()=>r()));
}
