// Built browser inspector + actual local relay + normalized fixture events.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {WebSocket} from 'ws';
import {createLiveServer} from '../../server/http.ts';
import {parseTwitchIrcLine,normalizeTwitchIrcFrame} from '@myrqyry/chatbus';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
let callbacks;
const source={connect(input){callbacks=input;input.onStateChange?.('connected');return {close(){}};},emotes:async()=>({complete:true,emotes:{}})};
const host=await createLiveServer({port:0,restore:false,source,eventInspector:true,root:process.env.INSPECTOR_BUILD??resolve(root,'dist-demo'),cosmetics:()=>({resolve:async()=>null})});
let browser;const sockets=[];
try{
 await fetch(host.address+'/api/live/connect',{method:'POST',headers:{Origin:host.address,'Content-Type':'application/json'},body:JSON.stringify({channel:'garden'})});
 callbacks.onEventSubHealth({reason:'degraded',active:['channel.chat.message']});
 for(const topics of ['chat','signals']){
  const ws=new WebSocket(host.address.replace('http:','ws:')+'/live?topics='+topics,{origin:host.address});
  sockets.push(ws);await new Promise((ok,bad)=>{ws.once('open',ok);ws.once('error',bad);});
 }
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1050,height:700}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(host.address+'/event-inspector.html');
 await page.getByText('Observing',{exact:true}).waitFor();
 assert.equal(await page.locator('#clients').textContent(),'2');
 assert.match(await page.locator('#sources').textContent(),/EventSub degraded.*channel.chat.message/);
 const emit=()=>callbacks.onEvent(normalizeTwitchIrcFrame(parseTwitchIrcLine('@id=secret-message;display-name=Viewer;user-id=secret-user :viewer!viewer@viewer.tmi.twitch.tv PRIVMSG #garden :secret-text'),{channel:'garden',fallbackId:'unused'}));
 emit();
 await page.locator('#rows tr').first().waitFor();
 assert.deepEqual(await page.locator('#rows tr').first().locator('td').allTextContents().then(a=>a.slice(1)),['twitch/garden','message','unspecified','1','1','0']);
 await page.locator('#pause').click();
 callbacks.onEvent({type:'follow',id:'f',platform:'twitch',channelName:'garden',timestamp:Date.now(),origin:'test'});
 await page.waitForTimeout(1300);
 assert.equal(await page.locator('#count').textContent(),'1');
 await page.locator('#pause').click();
 await page.waitForFunction(()=>document.getElementById('count')?.textContent==='2');
 await page.locator('#filter').fill('test');
 assert.equal(await page.locator('#rows tr').count(),1);
 assert.match(await page.locator('#rows').textContent(),/followtest/);
 assert.ok(!(await page.locator('main').textContent()).includes('secret-text'));
 assert.deepEqual(errors,[]);
 console.log('Inspector: real relay subscription health, routing, provenance, pause/resume, filter and privacy — passed');
}finally{await browser?.close();for(const ws of sockets)ws.terminate();await host.close();}
