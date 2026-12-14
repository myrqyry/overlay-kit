// Real built browser sources, CSS animation timelines and source-scoped synthetic inputs.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {preview} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await preview({root,preview:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 const ctx=await browser.newContext({viewport:{width:960,height:540}}),errors=[];
 const base=server.resolvedUrls.local[0];
 const open=async(url)=>{const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base+url);return page;};
 const sendChat=(page,id)=>page.evaluate(id=>window.postMessage({type:'overlay-kit-simulated-chat',message:{id,sourceId:'preview:simulator',timestamp:Date.now(),user:{name:'Viewer',badges:[]},parts:[{type:'text',text:'Hello!'},{type:'emote',emote:{id:'heart',code:'Heart',url:'/assets/heart.svg',overlays:[],modifiers:[]}}]}},location.origin),id);
 const sendEvent=(page,id,phase)=>page.evaluate(({id,phase})=>{
  const time=Date.now();
  window.postMessage({type:'overlay-kit-event-preview',signal:{schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',channelId:'garden',origin:'test'},event:{type:phase?'hype-train':'raid',id:id+(phase??''),occurredAtMs:time,receivedAtMs:time},actor:{platform:'twitch',username:'viewer',displayName:'Viewer'},...(phase?{hypeTrain:{id,phase,level:1,total:100,progress:50,goal:200,expiresAtMs:time+10000}}:{measurements:{count:30}})}},location.origin);
 },{id,phase});
 const name=(locator)=>locator.evaluate(el=>getComputedStyle(el).animationName);
 const motionSample=async(locator,animationName)=>{
  assert.equal(await name(locator),animationName);
  const values=await locator.evaluate((el,n)=>{
   const animation=el.getAnimations().find(a=>a.animationName===n);
   if(!animation)return null;
   const duration=Number(animation.effect.getComputedTiming().duration);
   animation.pause();const samples=[.1,.5,.85].map(t=>{animation.currentTime=duration*t;const s=getComputedStyle(el);return [s.transform,s.clipPath,s.opacity,s.filter].join('|');});animation.play();
   return samples;
  },animationName);
  assert.ok(values&&new Set(values).size>=2,animationName+' has actual changing visual state');
 };
 const results=[];
 for(const [enter,exit,path,letter] of [['iris-open','iris-close','figure-eight','domino'],['diagonal-reveal','diagonal-wipe','pendulum','elastic'],['rubber-stamp','rubber-peel','zigzag','domino'],['color-bloom','color-drain','figure-eight','domino'],['prism-reveal','prism-dissolve','pendulum','elastic'],['pigment-wash','afterglow','zigzag','domino'],['soft-land','wave','figure-eight','domino'],['wave','twist','pendulum','elastic'],['twist','iris-close','zigzag','domino']]){
  const inName=(['color-bloom','prism-reveal','pigment-wash'].includes(enter)?'wall-in-':'chat-in-')+enter;
  const outName=(['color-drain','prism-dissolve','afterglow'].includes(exit)?'wall-out-':'chat-out-')+exit;
  const chat=await open('chat.html?preview=1&live=0&ttl=3&enter='+enter+'&exit='+exit+'&enterMs=1000&exitMs=800&letterEnter='+letter);
  const wall=await open('wall.html?preview=1&live=0&wallTtl=3&wallEnter='+enter+'&wallExit='+exit+'&wallEnterMs=1000&wallExitMs=800&motion='+path+'&speed=2');
  const events=await open('events.html?preview=1&live=0&eventDuration=3&eventMotion='+enter+'&eventExit='+exit+'&eventMotionMs=1000&eventExitMs=800&hypeTrain=1&widgetMotion='+enter+'&widgetExit='+exit+'&widgetMotionMs=1000&widgetExitMs=800&eventSound=off');
  try{
   await Promise.all([sendChat(chat,'motion-chat'),sendChat(wall,'motion-wall'),sendEvent(events,'motion-event')]);
   const row=chat.locator('[data-message-id=motion-chat]'),item=wall.locator('[data-wall-item^=motion-wall]'),visual=item.locator('.overlay-wall-visual'),card=events.locator('.overlay-event-alert');
   await Promise.all([row.waitFor({state:'attached'}),item.waitFor({state:'attached'}),card.waitFor({state:'attached'})]);
   await Promise.all([motionSample(row,inName),motionSample(visual,inName),motionSample(item,'wall-'+path),motionSample(card,inName)]);
   assert.equal(await name(row.locator('.overlay-letter').first()),'chat-letter-in-'+letter);
   await Promise.all([chat.locator('[data-message-id=motion-chat][data-phase=exiting]').waitFor({state:'attached'}),wall.locator('[data-wall-item^=motion-wall] [data-wall-phase=exiting]').waitFor({state:'attached'}),events.locator('.overlay-event-alert[data-phase=exiting]').waitFor({state:'attached'})]);
   assert.equal(await name(row),outName);assert.equal(await name(visual),outName);assert.equal(await name(card),outName);
   await Promise.all([row.waitFor({state:'detached'}),item.waitFor({state:'detached'}),card.waitFor({state:'detached'})]);
   await sendEvent(events,'train','begin');const widget=events.locator('.overlay-hype-train-card');await widget.waitFor({state:'attached'});
   await motionSample(widget,inName);await sendEvent(events,'train','end');
   await events.locator('.overlay-hype-train-card[data-widget-motion=completion]').waitFor({state:'attached'});
   assert.equal(await name(widget),outName);
   await Promise.all([chat.emulateMedia({reducedMotion:'reduce'}),wall.emulateMedia({reducedMotion:'reduce'}),events.emulateMedia({reducedMotion:'reduce'})]);
   await Promise.all([sendChat(chat,'motion-reduced'),sendChat(wall,'motion-reduced'),sendEvent(events,'motion-reduced')]);
   const reducedChat=chat.locator('[data-message-id=motion-reduced]'),reducedWall=wall.locator('[data-wall-item^=motion-reduced]'),reducedAlert=events.locator('.overlay-event-alert');
   await Promise.all([reducedChat.waitFor({state:'attached'}),reducedWall.waitFor({state:'attached'}),reducedAlert.waitFor({state:'attached'})]);
   assert.equal(await name(reducedChat),'none');assert.equal(await name(reducedWall),'none');assert.equal(await name(reducedWall.locator('.overlay-wall-visual')),'none');assert.equal(await name(reducedAlert),'none');assert.equal(await name(widget),'none');
   results.push({enter,exit,path,letter,liveCssTimelines:true,naturalExpiry:true,widget:true,reducedMotion:true});
  }finally{await Promise.all([chat.close(),wall.close(),events.close()]);}
 }
 // A selected letter exit uses the existing final-grapheme completion path.
 for(const letter of ['domino','elastic']){
  const chat=await open('chat.html?preview=1&live=0&ttl=1&enter=none&exit=fade&exitMs=800&letterExit='+letter);
  try{
   await sendChat(chat,'letter-exit');
   const row=chat.locator('[data-message-id=letter-exit]');await row.waitFor({state:'attached'});
   await chat.locator('[data-message-id=letter-exit][data-phase=exiting]').waitFor({state:'attached'});
   assert.equal(await name(row.locator('.overlay-letter').last()),'chat-letter-out-'+letter);
   await row.waitFor({state:'detached'});
   results.push({letterExit:letter,naturalExpiry:true});
  }finally{await chat.close();}
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify(results,null,2));
}finally{await browser?.close();await server.httpServer.close();}
