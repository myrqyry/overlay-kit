import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {WebSocketServer,type WebSocket} from 'ws';
import type {ChatEvent} from '@myrqyry/chatbus';
import {createLiveServer} from '../../server/http';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const wss=new WebSocketServer({host:'127.0.0.1',port:0});
await new Promise<void>(r=>wss.once('listening',r));
let peer:WebSocket|undefined;
wss.on('connection',ws=>{
 peer=ws;ws.send(JSON.stringify({op:0,d:{rpcVersion:1}}));
 ws.on('message',raw=>{
  const p=JSON.parse(String(raw));
  if(p.op===1)ws.send(JSON.stringify({op:2,d:{negotiatedRpcVersion:1}}));
  if(p.op===6)ws.send(JSON.stringify({op:7,d:{requestId:p.d.requestId,requestType:p.d.requestType,requestStatus:{result:true},responseData:{currentProgramSceneName:'BRB'}}}));
 });
});
let emit:((event:ChatEvent)=>void)|undefined;
const host=await createLiveServer({port:0,root:resolve(root,'dist-demo'),restore:false,localActions:true,
 obs:{port:(wss.address() as {port:number}).port,scenes:new Map([['BRB',{events:'brb',pauseAlerts:true}],['Game',{events:'game'}]])},
 source:{connect(input){emit=input.onEvent;input.onStateChange?.('connected');return {close(){}};},emotes:async()=>({complete:true,emotes:{}})},
 cosmetics:()=>({resolve:async()=>null})});
let browser:any;
try{
 const post=(path:string,data:unknown)=>fetch(host.address+path,{method:'POST',headers:{Origin:host.address,'Content-Type':'application/json'},body:JSON.stringify(data)});
 const publish=async(name:string,font:number)=>assert.equal((await post('/api/profiles',{view:'events',name,query:'eventFont='+font+'&eventDuration=3&eventExit=none&eventSound=off'})).status,200);
 await publish('base',21);await publish('brb',44);await publish('game',30);
 assert.equal((await post('/api/live/connect',{platform:'twitch',channel:'garden'})).status,200);
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const context=await browser.newContext(),errors:string[]=[];
 const open=async(url:string)=>{const page=await context.newPage();page.on('pageerror',(e:Error)=>errors.push(e.message));await page.goto(host.address+url);return page;};
 const page=await open('/events.html?profile=base&obsScene=1&control=main');
 const ordinary=await open('/events.html?profile=base');
 const dock=await open('/local-controls.html?view=events&target=main');
 const wall=await open('/wall.html?control=wall&wallTriggers='+encodeURIComponent('!hype -> confetti @mods 4s'));
 await page.locator('#overlay-root[data-control-state=connected]').waitFor({state:'attached'});
 await wall.locator('#overlay-root[data-control-state=connected]').waitFor({state:'attached'});
 const click=async(name:string)=>{await dock.bringToFront();await dock.getByRole('button',{name,exact:true}).click();await dock.waitForFunction(()=>document.querySelector('#status')?.textContent?.startsWith('Sent to 1 connected'));await page.bringToFront();await page.waitForTimeout(150);};
 await page.locator('#overlay-root[data-obs-scene-state=ready][data-obs-profile-name=brb]').waitFor({state:'attached'});
 await ordinary.locator('#overlay-root[data-profile-state=connected]').waitFor({state:'attached'});
 const readFont=async(p:any)=>p.evaluate(()=>Array.from(document.querySelectorAll<HTMLElement>('#overlay-root *')).map(el=>el.style.getPropertyValue('--events-font')).find(Boolean));
 assert.equal(await readFont(page),'44px');assert.equal(await readFont(ordinary),'21px');
 emit!({type:'raid',platform:'twitch',timestamp:Date.now(),channelName:'garden',user:{platform:'twitch',id:'raider',username:'raider'},data:{count:37}});
 await ordinary.locator('.overlay-event-alert').waitFor();
 await page.locator('#overlay-root[data-control-pending="1"][data-control-paused=true]').waitFor({state:'attached',timeout:5000});
 await page.waitForTimeout(1300);assert.equal(await page.locator('.overlay-event-alert').count(),0);
 await publish('brb',48);await page.waitForFunction(()=>Array.from(document.querySelectorAll<HTMLElement>('#overlay-root *')).some(el=>el.style.getPropertyValue('--events-font')==='48px'));
 assert.equal(await page.locator('.overlay-event-alert').count(),0);
 const change=(sceneName:string)=>peer!.send(JSON.stringify({op:5,d:{eventType:'CurrentProgramSceneChanged',eventData:{sceneName}}}));
 await click('Pause alerts');
 await click('Resume alerts');
 await page.waitForTimeout(200);assert.equal(await page.locator('.overlay-event-alert').count(),0);
 await click('Pause alerts');
 change('Game');await page.locator('#overlay-root[data-obs-profile-name=game]').waitFor({state:'attached'});
 await page.waitForTimeout(250);assert.equal(await page.locator('.overlay-event-alert').count(),0);
 await click('Resume alerts');
 await page.locator('#overlay-root[data-control-paused=false]').waitFor({state:'attached',timeout:5000});
 await page.locator('.overlay-event-alert').waitFor({state:'attached',timeout:5000});
 assert.match(await page.locator('.overlay-event-message').textContent(),/37/);
 assert.equal(await readFont(page),'30px');
 await page.locator('.overlay-event-alert').waitFor({state:'detached'});
 await click('Replay last');await page.locator('.overlay-event-alert').waitFor();
 await click('Skip alert');await page.locator('.overlay-event-alert').waitFor({state:'detached'});
 await click('Mute audio');await click('Unmute audio');
 await dock.locator('#view').selectOption('wall');await dock.locator('#target').fill('wall');
 await click('Test command');await wall.bringToFront();await wall.locator('#overlay-root[data-trigger-effect=confetti]').waitFor({state:'attached',timeout:5000});
 dock.once('dialog',(dialog:any)=>dialog.accept());await click('Clear overlay');
 await wall.locator('#overlay-root[data-trigger-effect=confetti]').waitFor({state:'detached'});
 await dock.locator('#view').selectOption('events');await dock.locator('#target').fill('main');
 change('BRB');await page.locator('#overlay-root[data-obs-profile-name=brb]').waitFor({state:'attached'});
 peer!.terminate();await page.locator('#overlay-root[data-obs-scene-state=unavailable]').waitFor({state:'attached'});
 assert.equal(await readFont(page),'21px');assert.equal(await readFont(ordinary),'21px');
 assert.deepEqual(errors,[]);
 console.log({manualResumeCannotOverrideScene:true,sceneChangeCannotOverrideManualPause:true,queuedRaidResumed:true,actualDockReplayAndSkip:true,muteCommandsDelivered:true,configuredTriggerAndClear:true,ordinarySourceUnaffected:true,disconnectFallback:true});
}finally{await browser?.close();await host.close();for(const ws of wss.clients)ws.terminate();await new Promise<void>(r=>wss.close(()=>r()));}
