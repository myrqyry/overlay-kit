// Actual OBS browser source, reviewed widget, isolated profile, no live account.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash,randomUUID} from 'node:crypto';
import {spawn,type ChildProcess} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,openSync,closeSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createLiveServer} from '../../server/http';
import type {LiveSource} from '../../server/hub';
import {parseMessageFragments,normalizeKickOfficialEvent,type ChatEvent} from '@myrqyry/chatbus';

const widget=process.env.STREAMERBOT_WIDGET_DIR;
if(!widget)throw Error('Set STREAMERBOT_WIDGET_DIR to the reviewed remote-streamerbot-chat checkout');
const source=readFileSync(resolve(widget,'chat.html'),'utf8');
const sdk=readFileSync(resolve(widget,'streamerbot-client.js'));
const digest=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
assert.equal(digest(source),'9162a0c317f5344c38764e005cdf1cdb295432f46a3cdc1d184b6ac1eaf04815');
assert.equal(digest(sdk),'ded39c045100efa01cf3f6d5ff33281e49afff663592560652f417233113951f');
const marker='password: "", // fill in if you set a password in Streamer.bot';
assert.equal(source.split(marker).length,2);
const platform=process.argv[2]??'twitch';
assert(platform==='twitch'||platform==='youtube'||platform==='kick','Expected twitch, youtube or kick');
const yt={platform:'youtube' as const,channelName:'Fixture YouTube',channelId:'UC1234567890123456789012',videoId:'AbCdEfGhI12'};
const room=platform==='youtube'?yt:platform==='kick'?{platform:'kick' as const,channelName:'garden',channelId:'20'}:{platform:'twitch' as const,channelName:'example',channelId:'42'};
const channel=platform==='youtube'?yt.videoId:room.channelName;
const password='obs-widget-fixture-only';
const reportScript=`<script>
let last='';
const errors=[];
window.addEventListener('error',e=>errors.push(e.message));
window.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
setInterval(()=>{
 const rows=[...document.querySelectorAll('#chat-twitch .message, #chat-youtube .message')].map(e=>({id:e.id,text:e.innerText,visible:e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0}));
 const state={ua:navigator.userAgent,secure:isSecureContext,crypto:!!crypto.subtle,status:document.querySelector('#status')?.textContent,rows,pills:[...document.querySelectorAll('#events-track .event-pill')].map(e=>e.innerText),errors:errors.slice(0,10)};
 const json=JSON.stringify(state);
 if(json!==last){last=json;fetch('/probe',{method:'POST',body:json}).catch(()=>{});}
},100);
</script>`;
const html=source.replace(marker,'password: '+JSON.stringify(password)+',').replace('</head>',reportScript+'</head>');
type State={ua:string;secure:boolean;crypto:boolean;status:string;rows:Array<{id:string;text:string;visible:boolean}>;pills:string[];errors:string[]};
let state:State|undefined,connectSource='';
const http=createServer(async(req,res)=>{
 res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' "+connectSource+"; base-uri 'none'; form-action 'none'");
 if(req.method==='GET'&&req.url?.startsWith('/chat.html?')){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(html);}
 else if(req.method==='GET'&&req.url==='/streamerbot-client.js'){res.writeHead(200,{'content-type':'application/javascript'});res.end(sdk);}
 else if(req.method==='POST'&&req.url==='/notify'){res.writeHead(204);res.end();}
 else if(req.method==='POST'&&req.url==='/probe'){
  let body='';for await(const chunk of req){body+=String(chunk);if(body.length>16384){res.writeHead(413).end();return;}}
  try{state=JSON.parse(body) as State;res.writeHead(204).end();}catch{res.writeHead(400).end();}
 }else res.writeHead(404).end();
});
const dir=mkdtempSync(join(tmpdir(),'streamerbot-native-widget-'));
const logPath=join(dir,'obs.log');
let obs:ChildProcess|undefined,fd:number|undefined,host:Awaited<ReturnType<typeof createLiveServer>>|undefined;
let emit:((event:ChatEvent)=>void)|undefined,connections=0,closed=0;
const native:LiveSource={connect(input){connections++;emit=input.onEvent;input.onStateChange?.('connected');return{close(){closed++;}};},emotes:async()=>({emotes:{},complete:true})};
async function until(predicate:()=>boolean,label:string,ms=15000){
 const end=Date.now()+ms;
 while(Date.now()<end){if(predicate())return;if(obs?.exitCode!=null)throw Error('OBS exited: '+obs.exitCode);await delay(100);}
 throw Error('Timed out: '+label);
}
try{
 await new Promise<void>((r,j)=>{http.once('error',j);http.listen(0,'127.0.0.1',r);});
 const addr=http.address();assert(addr&&typeof addr!=='string');
 const origin='http://127.0.0.1:'+addr.port;
 host=await createLiveServer({port:0,restore:false,source:native,...(platform==='kick'?{kickBindings:[{channelName:'garden',broadcasterId:'1',nativeChannelId:'20'}]}:{}),streamerbotOutput:{room,password,port:0,origins:[origin]}});
 assert(host.streamerbotOutputUrl);connectSource=host.streamerbotOutputUrl;
 const url=origin+'/chat.html?host=127.0.0.1&port='+new URL(connectSource).port;
 const config=join(dir,'config','obs-studio'),profile=join(config,'basic/profiles/Probe'),scenes=join(config,'basic/scenes');
 mkdirSync(profile,{recursive:true});mkdirSync(scenes,{recursive:true});
 writeFileSync(join(config,'user.ini'),'[General]\nFirstRun=true\nBrowserHWAccel=false\nLastVersion=537001984\n[Basic]\nProfile=Probe\nProfileDir=Probe\nSceneCollection=Probe\nSceneCollectionFile=Probe\nConfigOnNewProfile=false\n[BasicWindow]\nPreviewEnabled=true\n');
 writeFileSync(join(config,'global.ini'),'[General]\nFirstRun=true\nBrowserHWAccel=false\n[Video]\nRenderer=OpenGL\n');
 const width=800,height=450;
 writeFileSync(join(profile,'basic.ini'),'[General]\nName=Probe\n[Video]\nBaseCX='+width+'\nBaseCY='+height+'\nOutputCX='+width+'\nOutputCY='+height+'\nFPSCommon=10\n[Audio]\nSampleRate=48000\nChannelSetup=Stereo\n');
 const src=(name:string,id:string,settings:unknown)=>({name,id,versioned_id:id,uuid:randomUUID(),prev_ver:537001984,settings,enabled:true,volume:1,balance:.5,mixers:0,muted:true});
 const browser=src('Widget','browser_source',{url,width,height,shutdown:false,shutdown_when_not_visible:false});
 const scene={...src('Probe','scene',{items:[{name:browser.name,source_uuid:browser.uuid,visible:true,locked:false,rot:0,align:5,bounds_type:0,bounds_align:0,pos:{x:0,y:0},scale:{x:1,y:1},bounds:{x:0,y:0},id:1}],id_counter:1}),canvas_uuid:'6c69626f-6273-4c00-9d88-c5136d61696e'};
 writeFileSync(join(scenes,'Probe.json'),JSON.stringify({name:'Probe',sources:[browser,scene],groups:[],scene_order:[{name:'Probe'}],current_scene:'Probe',current_program_scene:'Probe',current_transition:'Fade',transition_duration:300,transitions:[],quick_transitions:[],saved_projectors:[],resolution:{x:width,y:height},migration_resolution:{x:width,y:height},version:2,canvases:[]}));
 fd=openSync(logPath,'w');
 const args=['--multi','--safe-mode','--disable-shutdown-check','--no-updater','--disable-missing-files-check','--collection','Probe','--profile','Probe','--scene','Probe'];
 const env={...process.env,HOME:dir,XDG_CONFIG_HOME:join(dir,'config'),XDG_DATA_HOME:join(dir,'data'),XDG_CACHE_HOME:join(dir,'cache'),LIBGL_ALWAYS_SOFTWARE:'1',QT_QPA_PLATFORM:'xcb',LP_NUM_THREADS:'2'};
 obs=spawn('xvfb-run',['-a','-s','-screen 0 1024x768x24','obs',...args],{detached:true,env,stdio:['ignore',fd,fd]});
 await until(()=>state?.status==='Connected','authenticated CEF widget',35000);
 assert(state?.secure&&state.crypto,'loopback secure context and WebCrypto');
 console.log('OBS browser connected:',state.ua);
 const post=(route:string,body:object)=>fetch(host!.address+'/api/live/'+route,{method:'POST',headers:{origin:host!.address,'content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await post('connect',{platform,channel})).status,200);
 assert.equal(connections,1);assert(emit);
 if(platform==='twitch'){
 const user={platform:'twitch' as const,id:'123',username:'alice',displayName:'Alice'};
 const make=(id:string,text:string):ChatEvent=>{
  const message={...room,platform:'twitch' as const,id,user,text,timestamp:Date.now(),fragments:parseMessageFragments(text)};
  return {...message,type:'message',origin:'live',message};
 };
 // Use a fresh probe until the SDK's subscriptions are active, never replay it.
 for(let n=0;n<20&&!state?.rows.some(r=>r.id.startsWith('ready-'));n++){emit(make('ready-'+n,'ready'));await delay(150);}
 await until(()=>!!state?.rows.some(r=>r.id.startsWith('ready-')),'subscription delivery');
 emit({...make('replay','replay'),origin:'replay'});
 emit(make('one','OBS widget proof'));emit(make('one','OBS widget proof'));
 await until(()=>!!state?.rows.some(r=>r.id==='one'&&r.visible&&r.text.includes('OBS widget proof')),'visible native chat');
 assert.equal(state?.rows.filter(r=>r.id==='one').length,1);
 assert.equal(state?.rows.some(r=>r.id==='replay'),false);
 emit({...make('one',''),type:'message-delete',message:undefined,data:{messageId:'one',targetUserId:'123',targetUsername:'alice'}});
 await until(()=>state?.rows.some(r=>r.id==='one')===false,'deletion');
 emit(make('ban-one','ban proof'));
 await until(()=>!!state?.rows.some(r=>r.id==='ban-one'),'ban target');
 emit({...make('ban',''),type:'user-ban',message:undefined,data:{reason:'fixture'}});
 await until(()=>state?.rows.length===0,'ban removal');
 const alert=(id:string,type:ChatEvent['type'],data:Record<string,unknown>):ChatEvent=>({...make(id,''),type,message:undefined,data});
 for(const e of [
  alert('sub','subscription',{subscriptionPhase:'start',tier:'1000',durationMonths:1}),
  alert('resub','subscription',{subscriptionPhase:'resub',tier:'2000',durationMonths:2,months:8}),
  alert('gift','gift-subscription',{tier:'1000',durationMonths:1,recipientUserId:'456',recipientUsername:'bob'}),
  alert('raid','raid',{viewers:42}),alert('cheer','cheer',{bits:150}),
  alert('reward','reward-redemption',{redemptionId:'r1',reward:{id:'reward',title:'Song',cost:100},redeemedAt:new Date().toISOString(),status:'unfulfilled'}),
 ])emit(e);
 await until(()=>state?.pills.length===6,'six native alert labels');
 for(const value of ['Tier 1 Sub for 1 months','Tier 2 ReSub for 2 months','Tier 1 to bob','with 42 viewers','150','Song'])assert(state!.pills.some(p=>p.includes(value)),value);
 assert.equal((await post('disconnect',{platform,channel})).status,200);
 emit(make('late','late event'));
 }else if(platform==='youtube'){
 const evidence={videoId:yt.videoId,channelId:yt.channelId,liveChatId:'verified-chat'};
 const user={platform:'youtube' as const,id:'viewer',username:'viewer',displayName:'YouTube Viewer'};
 const alert=(id:string,type:ChatEvent['type'],data:object):ChatEvent=>({...yt,id,type,user,timestamp:Date.now(),origin:'live',data:{...data,youtubeBroadcast:evidence}});
 const make=(id:string,text:string):ChatEvent=>({...alert(id,'message',{}),message:{...yt,id,user,text,timestamp:Date.now(),fragments:parseMessageFragments(text)}});
 for(let n=0;n<20&&!state?.rows.some(r=>r.id.startsWith('ready-'));n++){emit(make('ready-'+n,'ready'));await delay(150);}
 await until(()=>!!state?.rows.some(r=>r.id.startsWith('ready-')),'YouTube subscription delivery');
 const wrong=make('wrong','wrong broadcast');
 emit({...wrong,data:{youtubeBroadcast:{...evidence,videoId:'wrong-video'}}});
 emit({...make('replay','replay'),origin:'replay'});
 emit(make('yt-one','YouTube proof'));emit(make('yt-one','YouTube proof'));
 await until(()=>!!state?.rows.some(r=>r.id==='yt-one'&&r.visible&&r.text.includes('YouTube proof')),'YouTube chat');
 assert.equal(state?.rows.filter(r=>r.id==='yt-one').length,1);
 assert.equal(state?.rows.some(r=>r.id==='wrong'||r.id==='replay'),false);
 emit(alert('ban','user-ban',{banType:'permanent'}));
 await until(()=>state?.rows.length===0,'YouTube ban removal');
 const paid={amountMicros:'2500000',currency:'USD',amountDisplayString:'$2.50',tier:2};
 for(const e of [
  alert('super','donation',{kind:'super-chat',...paid,userComment:'Thanks'}),
  alert('sticker','donation',{kind:'super-sticker',...paid,superStickerMetadata:{stickerId:'sticker-1'}}),
  alert('member','subscription',{kind:'new-member',isUpgrade:false,memberLevelName:'Gold'}),
  alert('milestone','subscription',{kind:'member-milestone',memberMonth:12,memberLevelName:'Gold'}),
  alert('purchase','gift-subscription',{kind:'membership-gifting',giftMembershipsCount:5,giftMembershipsLevelName:'Gold'}),
  alert('receipt','gift-subscription',{kind:'gift-membership-received',gifterChannelId:'UCabcdefghijklmnopqrstuv',memberLevelName:'Gold'}),
 ]){emit(e);emit(e);}
 await until(()=>state?.pills.length===6,'six YouTube alert labels');
 for(const value of ['SuperChat','SuperSticker','NewSponsor','MemberMileStone','12 months','MembershipGift','5 gifted','GiftMembershipReceived'])assert(state!.pills.some(p=>p.includes(value)),value);
 }else{
 const coordinator=host.kickCoordinator!;
 coordinator.setOfficialCoverage('garden',['channel.followed','channel.subscription.new','channel.subscription.renewal','channel.subscription.gifts']);
 const broadcaster={user_id:1,channel_slug:'garden'},actor={user_id:2,username:'fox'};
 const dates={created_at:'2026-12-11T12:00:00Z',expires_at:'2027-01-11T12:00:00Z'};
 const recipient={user_id:3,username:'owl'};
 const make=(id:string,type:Parameters<typeof normalizeKickOfficialEvent>[0],body:object)=>{
  const e=normalizeKickOfficialEvent(type,{broadcaster,...body},{id,timestamp:Date.now(),broadcasterId:'1'});
  assert(e);return e;
 };
 await delay(1000);
 const events=[
  make('follow','channel.followed',{follower:actor}),
  make('sub','channel.subscription.new',{subscriber:actor,duration:1,...dates}),
  make('resub','channel.subscription.renewal',{subscriber:actor,duration:3,...dates}),
  make('gift','channel.subscription.gifts',{gifter:actor,giftees:[recipient],...dates}),
  make('mass','channel.subscription.gifts',{gifter:{is_anonymous:true,user_id:null,username:null},giftees:[recipient,{user_id:4,username:'cat'}],...dates}),
 ];
 emit({...events[1],id:'public',channelId:'20',data:{months:1}});
 for(const e of events){assert(coordinator.receiveOfficial(e));assert(coordinator.receiveOfficial(e));}
 await until(()=>state?.pills.length===5,'five Kick alert labels');
 for(const value of ['Follow','Subscription','1 months','Resubscription','3 months','GiftSubscription','1 gifted','MassGiftSubscription','2 gifted'])assert(state!.pills.some(p=>p.includes(value)),value);
 assert.equal((await post('disconnect',{platform,channel})).status,200);
 assert.equal(coordinator.receiveOfficial({...events[0],id:'late'}),false);
 }
 if(platform==='youtube')assert.equal((await post('disconnect',{platform,channel})).status,200);
 assert.equal(closed,1);
 const before=JSON.stringify(state?.pills);
 await delay(500);
 assert.equal(state?.rows.length,0);assert.equal(JSON.stringify(state?.pills),before);assert.deepEqual(state?.errors,[]);
 const log=readFileSync(logPath,'utf8');
 assert.match(log,/obs-browser/i);assert.match(log,/browser_source/i);
 console.log('PASS actual OBS/CEF widget '+platform+', host-owned source, authenticated event rendering and source teardown:',JSON.stringify(state));
}catch(error){console.error('Last probe:',JSON.stringify(state));try{console.error(readFileSync(logPath,'utf8').split('\n').slice(-60).join('\n'));}catch{}throw error;}
finally{
 if(obs?.pid){try{process.kill(-obs.pid,'SIGTERM');}catch{}for(let i=0;i<30&&obs.exitCode===null&&obs.signalCode===null;i++)await delay(100);try{process.kill(-obs.pid,'SIGKILL');}catch{}}
 if(fd!==undefined)closeSync(fd);
 await host?.close();await new Promise<void>(r=>http.close(()=>r()));
 rmSync(dir,{recursive:true,force:true});
}
