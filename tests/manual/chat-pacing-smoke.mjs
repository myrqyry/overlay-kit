// Real Studio inspector, Chat preview and independent browser source.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-chat-pacing',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 const studio=await context.newPage(),source=await context.newPage(),errors=[];
 for(const page of [studio,source])page.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];
 await source.goto(base+'chat.html?live=0&max=300&ttl=120&enter=none');
 await studio.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:true,avatars:false,events:false})));
 await studio.goto(base+'?max=300&ttl=120&enter=none&deleteEffect=none&chatEmoteSafety=static-only');
 await studio.locator('#edit-chat').click();
 await studio.locator('#chat-preview[data-preview-ready=true]').waitFor();
 await studio.evaluate(()=>{const f=document.querySelector('#chat-preview');const u=new URL(f.src);u.searchParams.set('live','0');f.dataset.previewReady='false';f.src=u.href;});
 await studio.locator('#chat-preview[data-preview-ready=true]').waitFor();
 const frame=studio.frameLocator('#chat-preview');
 await studio.locator('#search-options').fill('Readable message pace');
 await studio.locator('#opt-chatPacingRate').evaluate(el=>{el.value='1';el.dispatchEvent(new Event('change',{bubbles:true}));});
 assert.equal(new URL(await studio.locator('#chat-url').evaluate(el=>el.href)).searchParams.get('chatPacingRate'),'1');
 const message=(id,patch={})=>({id,timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'preview:simulator',user:{name:'Fox',id:'fox',username:'fox',badges:[]},parts:[{type:'text',text:id}],...patch});
 const priority=[
 message('reply',{reply:{parentMessageId:'ordinary0'}}),
 message('mention',{parts:[{type:'mention',text:'@garden',username:'garden'}]}),
 message('plain',{parts:[{type:'text',text:'hey @garden!'}]}),
 message('highlight',{traits:{highlighted:true}}),
 message('reward',{traits:{customRewardId:'reward'}}),
 message('mod',{user:{...message('x').user,roles:['moderator']}}),
 message('owner',{user:{...message('x').user,roles:['broadcaster']}}),
 message('paid',{parts:[{type:'emote',bits:100,emote:{id:'bits',code:'Bits100',url:'/assets/smile.svg',animated:true,overlays:[],modifiers:[]}}]}),
 ];
 const send=messages=>studio.evaluate(messages=>{
  const f=document.querySelector('#chat-preview');
  for(const message of messages)f.contentWindow.postMessage({type:'overlay-kit-simulated-chat',message},location.origin);
 },messages);
 await send([...Array.from({length:80},(_,i)=>message('ordinary'+i)),...priority]);
 await frame.locator('[data-message-id=paid]').waitFor({state:'attached'});
 assert.equal(await frame.locator('[data-message-id^=ordinary]').count(),1);
 for(const item of priority)assert.equal(await frame.locator('[data-message-id="'+item.id+'"]').count(),1);
 assert.match(await frame.locator('[data-message-id=paid]').textContent(),/100 bits/);
 assert.equal(await source.locator('[data-message-id]').count(),0);
 await studio.waitForTimeout(1100);
 await send([message('after-burst')]);
 await frame.locator('[data-message-id=after-burst]').waitFor({state:'attached'});
 assert.equal(await frame.locator('[data-message-id^=ordinary]').count(),1);
 await studio.locator('#opt-chatPacingRate').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await send([message('off1'),message('off2')]);
 await frame.locator('[data-message-id=off2]').waitFor({state:'attached'});
 assert.equal(await frame.locator('[data-message-id=off1]').count(),1);
 // Exercise the actual moderation dispatch against a real rendered feed.
 const moderation=await source.evaluate(async()=>{
  const {createChatFeed}=await import('/src/views.ts');const {applyLiveEvent}=await import('/src/live-client.ts');
  const root=document.createElement('div');document.body.append(root);
  let time=0;
  const feed=createChatFeed(root,{pacingRate:1,pacingNow:()=>time,deleteEffect:'none',enter:'none',ttlMs:60000});
  const msg=(id)=>({id,timestamp:1,sourceId:'twitch:garden',user:{name:'Fox',id:'fox',badges:[]},parts:[{type:'text',text:id}]});
  try{
   applyLiveEvent(feed,{type:'message',message:msg('shown')});
   applyLiveEvent(feed,{type:'message',message:msg('sampled')});
   applyLiveEvent(feed,{type:'delete',messageId:'shown'});
   applyLiveEvent(feed,{type:'delete',messageId:'sampled'});
   const empty=root.querySelectorAll('[data-message-id]').length===0;
   time=1000;applyLiveEvent(feed,{type:'message',message:msg('next')});
   applyLiveEvent(feed,{type:'user-clear',sourceId:'twitch:garden',userId:'fox'});
   const userClear=root.querySelectorAll('[data-message-id]').length===0;
   time=2000;applyLiveEvent(feed,{type:'message',message:msg('source')});applyLiveEvent(feed,{type:'clear',sourceId:'twitch:garden'});
   return {empty,userClear,sourceClear:root.querySelectorAll('[data-message-id]').length===0};
  }finally{feed.dispose();root.remove();}
 });
 assert.deepEqual(moderation,{empty:true,userClear:true,sourceClear:true});
 assert.deepEqual(errors,[]);
 console.log({ordinaryBurst:80,ordinaryRendered:1,priorityRendered:8,paidCheerPreserved:true,noBacklog:true,liveSetting:true,moderation,sourceIsolation:true});
}finally{await browser?.close();await server.close();}
