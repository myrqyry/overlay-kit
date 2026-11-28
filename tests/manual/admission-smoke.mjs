// Real source and studio path: presentation filters never suppress authorized triggers.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-admission-smoke',server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 const studio=await context.newPage(),chat=await context.newPage(),wall=await context.newPage();
 const errors=[];for(const page of [studio,chat,wall])page.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];
 const query=new URLSearchParams({live:'0',hideCommands:'1',hideEmoteOnly:'1',chatTriggers:'!hype -> confetti @mods 6s',ttl:'120',enter:'none'});
 await chat.goto(base+'chat.html?'+query);
 await wall.goto(base+'wall.html?live=0&wallMaxPerMessage=3&wallMaxDuplicates=2&wallTtl=120&motion=still');
 await studio.goto(base+'?ttl=120&enter=none');
 await studio.locator('#edit-chat').click();
 await studio.locator('#chat-preview[data-preview-ready=true]').waitFor();
 const frame=studio.frameLocator('#chat-preview');
 await frame.locator('body').evaluate(()=>{window.lastAdmissionSettings=null;window.addEventListener('message',e=>{if(e.data?.type==='overlay-kit-preview-settings')window.lastAdmissionSettings=e.data.settings;});});
 const settingsApplied=async(expected)=>{await studio.waitForFunction(expected=>document.querySelector('#chat-preview').contentWindow.lastAdmissionSettings?.chatHideEmoteOnly===expected,expected);};
 await studio.locator('#search-options').fill('Hide bot commands');
 await studio.locator('#opt-chatHideCommands').check();
 await studio.locator('#search-options').fill('Hide emote-only messages');
 await studio.locator('#opt-chatHideEmoteOnly').check();
 await settingsApplied(true);
 const href=await studio.locator('#chat-url').evaluate(e=>e.href);
 assert.equal(new URL(href).searchParams.get('hideCommands'),'1');
 assert.equal(new URL(href).searchParams.get('hideEmoteOnly'),'1');
 const publish=async(packets)=>studio.evaluate(messages=>{
  const channel=new BroadcastChannel('myrqyry-overlay-kit-v1');
  for(const message of messages)channel.postMessage({type:'message',message});
  channel.close();
 },packets);
 const emote={type:'emote',emote:{id:'k',code:'Kappa',url:'/assets/smile.svg',overlays:[],modifiers:[]}};
 const other={type:'emote',emote:{...emote.emote,id:'m',code:'heart',url:'/assets/heart.svg'}};
 const packet=(id,parts,roles=[])=>({id,timestamp:Date.now(),platform:'twitch',channelName:'test',user:{name:'Moss',username:'moss',id:'moss',roles,badges:[]},parts});
 await publish([
  packet('hidden-command',[{type:'text',text:'!hype'}],['moderator']),
  packet('emote-spam',[emote,emote,emote,other,other]),
  packet('paid-cheer',[{...emote,bits:100}]),
  packet('normal',[{type:'text',text:'Visible message'},emote]),
 ]);
 await chat.locator('#overlay-root[data-trigger-effect=confetti]').waitFor();
 await chat.locator('[data-message-id=normal]').waitFor();
 await frame.locator('[data-message-id=normal]').waitFor();
 await wall.waitForFunction(()=>document.querySelectorAll('[data-wall-item]').length===5);
 for(const scope of [chat,frame]){
  assert.equal(await scope.locator('[data-message-id=hidden-command]').count(),0);
  assert.equal(await scope.locator('[data-message-id=emote-spam]').count(),0);
  assert.equal(await scope.locator('[data-message-id=paid-cheer]').count(),1);
 }
 const wallCount=await wall.locator('[data-wall-item]').count();
 // Turning the filters off changes future arrivals without replacing existing rows.
 await frame.locator('[data-message-id=normal]').evaluate(el=>window.admissionRow=el);
 await studio.locator('#opt-chatHideEmoteOnly').uncheck();
 await settingsApplied(false);
 await publish([packet('visible-emotes',[emote])]);
 await frame.locator('[data-message-id=visible-emotes]').waitFor();
 assert.ok(await frame.locator('[data-message-id=normal]').evaluate(el=>window.admissionRow===el));
 assert.equal(await chat.locator('[data-message-id=visible-emotes]').count(),0);
 assert.deepEqual(errors,[]);
 console.log({authorizedHiddenTrigger:true,hiddenEmoteSpam:true,paidCheerPreserved:true,wallCount,liveSettings:true,sameRow:true,ordinarySourceIndependent:true});
}finally{await browser?.close();await server.close();}
