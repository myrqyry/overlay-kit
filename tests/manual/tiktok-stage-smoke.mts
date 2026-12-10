// Controlled driver, actual Chatbus adapter -> mixer -> WS -> built stage.
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createLiveServer} from '../../server/http';
import {connectTikTokChat,type ChatEvent} from '@myrqyry/chatbus';
import {createStageSnapshot,stageSnapshotURL} from '../../src/stage-source';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const dir=mkdtempSync(join(tmpdir(),'overlay-tiktok-stage-'));
class Driver extends EventEmitter {
 async connect(){return {isConnected:true,roomId:'7260000000000000001'};}
 async disconnect(){}
}
const driver=new Driver();
let twitch:((event:ChatEvent)=>void)|undefined;
const host=await createLiveServer({port:0,root:resolve(root,'dist-demo'),restore:false,configPath:join(dir,'channels.json'),profilePath:join(dir,'profiles.json'),oauthFile:join(dir,'oauth.json'),source:{
 connect(input){
  if(input.platform==='tiktok')return connectTikTokChat({channel:input.channel,createDriver:()=>driver,onEvent:input.onEvent,onStateChange:input.onStateChange,onError:input.onError});
  twitch=input.onEvent;input.onStateChange?.('connected');return {close(){}};
 },emotes:async()=>({complete:true,emotes:{}})},cosmetics:()=>({resolve:async()=>null})});
let browser:any;
try{
 const base=host.address+'/',post=(path:string,value:unknown)=>fetch(base+path,{method:'POST',headers:{Origin:host.address,'Content-Type':'application/json'},body:JSON.stringify(value)});
 assert.equal((await post('api/live/connect',{platform:'twitch',channel:'garden'})).status,200);
 // Combine preserves existing mixer members.
 assert.equal((await post('api/live/connect',{platform:'tiktok',channel:'garden',combine:true})).status,200);
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors:string[]=[];
 page.on('pageerror',(e:Error)=>errors.push(e.message));
 const appearance={wall:'wallCueGroup=7&wallTriggers='+encodeURIComponent('tiktok-like >= 20 -> rain 5s\ntiktok-share -> confetti 5s\ntiktok-join -> pulse 5s\nraid -> spotlight 8s'),chat:'chatCueGroup=7&font=20',avatars:'avatarCueGroup=7',events:'eventCueGroup=7'};
 const snapshot=createStageSnapshot(base,(['wall','chat','avatars','events'] as const).map((view,i)=>({view,url:view+'.html?'+appearance[view],region:{x:i%2*50,y:Math.floor(i/2)*50,width:50,height:50}})));
 await page.goto(stageSnapshotURL(base,snapshot).replace('/stage.html','/flat-stage.html'));
 await page.locator('#stage-root[data-compositor=flat]').waitFor();
 await page.waitForFunction(()=>document.querySelectorAll('[data-cue-transport=stage]').length===4);
 const layer=(view:string)=>page.locator('[data-layer-view='+view+']');
 const user={id:'7260000000000000002',displayId:'viewer',nickname:'Viewer'};
 const common=(id:string)=>({msgId:id,roomId:'7260000000000000001',createTime:String(Date.now())});
 const shared='7260000000000000003';
 const twitchMsg={id:shared,platform:'twitch' as const,channelName:'garden',timestamp:Date.now(),user:{platform:'twitch' as const,id:user.id,username:'viewer'},text:'Twitch survivor',fragments:[{type:'text' as const,text:'Twitch survivor'}]};
 twitch!({type:'message',platform:'twitch',channelName:'garden',timestamp:Date.now(),message:twitchMsg});
 driver.emit('chat',{common:common(shared),user,content:'TikTok removal target'});
 driver.emit('chat',{common:common('other'),user,content:'TikTok user removal target'});
 await layer('chat').locator('.overlay-chat-message').filter({hasText:'TikTok removal target'}).waitFor();
 await layer('chat').locator('.overlay-chat-message').filter({hasText:'Twitch survivor'}).waitFor();
 driver.emit('like',{common:common('low'),user,count:19,total:'99999999999'});
 await page.waitForTimeout(200);assert.equal(await layer('wall').getAttribute('data-trigger-effect'),null);
 driver.emit('like',{common:common('hit'),user,count:20,total:'99999999999'});
 for(const [view,effect] of [['wall','rain'],['chat','spotlight'],['avatars','confetti'],['events','pulse']])await page.locator('[data-layer-view='+view+'][data-trigger-effect='+effect+']').waitFor();
 twitch!({type:'raid',platform:'twitch',origin:'live',channelName:'garden',id:'raid',timestamp:Date.now(),data:{count:23},user:{platform:'twitch',username:'raider'}});
 await page.locator('[data-layer-view=wall][data-trigger-effect=spotlight]').waitFor();
 driver.emit('share',{common:common('share'),user,shareCount:200});
 await page.waitForTimeout(300);assert.equal(await layer('wall').getAttribute('data-trigger-effect'),'spotlight');
 driver.emit('imDelete',{common:common('delete'),deleteMsgIds:[shared]});
 await layer('chat').locator('.overlay-chat-message').filter({hasText:'TikTok removal target'}).waitFor({state:'detached'});
 driver.emit('imDelete',{common:common('clear'),deleteUserIds:[user.id]});
 await layer('chat').locator('.overlay-chat-message').filter({hasText:'TikTok user removal target'}).waitFor({state:'detached'});
 assert.equal(await layer('chat').locator('.overlay-chat-message').filter({hasText:'Twitch survivor'}).count(),1);
 assert.deepEqual(errors,[]);
 console.log('PASS: actual TikTok adapter to managed stage, like threshold, four coordinated cues, raid priority, exact room-scoped message/user deletion');
}finally{await browser?.close();await host.close();rmSync(dir,{recursive:true,force:true});}
