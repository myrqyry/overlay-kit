// Static Pages output and actual Chatbus normalization with controlled IRC.
import assert from 'node:assert/strict';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {existsSync,statSync,readFileSync} from 'node:fs';
import {createStageSnapshot,stageSnapshotURL,fastStageURL} from '../../src/stage-source';
const repo=resolve(import.meta.dirname,'../..'),root=resolve(repo,'dist-pages');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(repo,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const base='https://myrqyry.github.io/overlay-kit/',errors:string[]=[],requests:string[]=[],sockets=new Map<string,any>(),closed:string[]=[];
const browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{
 const ctx=await browser.newContext({viewport:{width:1280,height:720}});
 // The controlled direct path avoids a worker-level network interception
 // limitation; existing independent shared-worker tests cover worker protocol.
 await ctx.addInitScript({content:"Object.defineProperty(window,'SharedWorker',{value:undefined});Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text}});"});
 await ctx.route(base+'**',async(r:any)=>{
  const file=resolve(root,new URL(r.request().url()).pathname.slice('/overlay-kit/'.length)||'index.html');
  if(!file.startsWith(root+'/')||!existsSync(file)||!statSync(file).isFile())return r.fulfill({status:404,body:'missing'});
  return r.fulfill({path:file,contentType:({'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain'} as Record<string,string>)[extname(file)]});
 });
 const art=readFileSync(resolve(repo,'public/assets/smile.svg'));
 await ctx.route(/^https:\/\/(?!myrqyry\.github\.io\/overlay-kit\/)/,async(r:any)=>r.fulfill(r.request().url().includes('static-cdn.jtvnw.net/emoticons/')?{contentType:'image/svg+xml',body:art}:{status:200,contentType:'application/json',body:'{}'}));
 await ctx.route('http://127.0.0.1:5220/**',(r:any)=>r.fulfill({status:404,body:'no native fixture'}));
 await ctx.routeWebSocket(/wss:\/\/irc-ws\.chat\.twitch\.tv/,(ws:any)=>{
  let room='';
  ws.onMessage((m:unknown)=>{const match=String(m).match(/JOIN #([a-z0-9_]+)/);if(match){
   room=match[1]!;assert.ok(!sockets.has(room),'Duplicate direct connection '+room);sockets.set(room,ws);
   ws.send('@emote-only=0 :tmi.twitch.tv ROOMSTATE #'+room+'\r\n');
  }});
  ws.onClose(()=>{if(room){closed.push(room);sockets.delete(room);}});
 });
 const page=await ctx.newPage();page.on('pageerror',(e:Error)=>errors.push(e.message as string));page.on('request',(r:any)=>requests.push(r.url()));
 const query='source=twitch:garden&source=twitch:second&chatProvider=chatbus';
 const snapshot=createStageSnapshot(base,(['wall','chat','avatars','events'] as const).map((view,i)=>({view,url:view+'.html?'+query+'&'+({wall:'wallCueGroup=7&wallTriggers='+encodeURIComponent('!hype -> confetti @mods 8s'),chat:'chatCueGroup=7&font=36',avatars:'avatarCueGroup=7',events:'eventCueGroup=7'}[view]),region:{x:(i%2)*50,y:Math.floor(i/2)*50,width:50,height:50}})));
 const link=fastStageURL(stageSnapshotURL(base,snapshot),'browser')!;
 await page.goto(link);
 await page.locator('#stage-root[data-compositor=flat]').waitFor();
 await page.waitForFunction(()=>document.querySelectorAll('[data-cue-transport=stage]').length===4);
 for(let i=0;i<100&&sockets.size<2;i++)await new Promise(r=>setTimeout(r,100));
 assert.equal(sockets.size,2);
 const message=(room:string,id:string,body:string,mod=false)=>sockets.get(room).send('@id='+id+';display-name=Viewer;user-id=42;color=#ff55aa;'+(mod?'mod=1;badges=moderator/1;': 'emotes=25:0-4;')+'tmi-sent-ts='+Date.now()+' :viewer!viewer@viewer.tmi.twitch.tv PRIVMSG #'+room+' :'+body+'\r\n');
 message('garden','flat-a','Kappa');message('second','flat-b','Kappa');
 const chat=page.locator('[data-layer-view=chat]'),wall=page.locator('[data-layer-view=wall]');
 await chat.locator('.overlay-chat-message').nth(1).waitFor();
 await wall.locator('[data-wall-item]').nth(1).waitFor();
 assert.equal(await chat.locator('.overlay-chat-message').first().evaluate((e:HTMLElement)=>getComputedStyle(e).fontSize),'36px');
 sockets.get('garden').send('@target-msg-id=flat-a :tmi.twitch.tv CLEARMSG #garden :Kappa\r\n');
 await page.waitForFunction(()=>document.querySelectorAll('[data-layer-view=chat] .overlay-chat-message').length===1);
 assert.equal(await wall.locator('[data-wall-item]').count(),1);
 message('second','flat-mod','!hype',true);
 for(const [view,effect] of [['wall','confetti'],['chat','spotlight'],['avatars','confetti'],['events','pulse']])await page.locator('[data-layer-view='+view+'][data-trigger-effect='+effect+']').waitFor();
 assert.equal(await page.locator('iframe').count(),0);
 assert.equal(sockets.size,2);
 await page.evaluate(()=>location.hash='invalid');
 await page.waitForFunction(()=>document.querySelectorAll('.stage-layer-surface').length===0);
 for(let i=0;i<60&&sockets.size;i++)await new Promise(r=>setTimeout(r,100));
 assert.deepEqual(closed.sort(),['garden','second']);
 assert.equal(errors.length,0,JSON.stringify(errors));
 assert.equal(requests.filter(u=>u.startsWith(base.replace('/overlay-kit/','/api/'))).length,0);
 await page.close();
 // Studio static build: select a room without enabling live preview.
 const studio=await ctx.newPage();studio.on('pageerror',(e:Error)=>errors.push(e.message as string));
 await studio.goto(base);
 await studio.waitForFunction(()=>document.querySelector('#live-status')?.textContent?.includes('Browser-direct'));
 await studio.locator('#live-channel').fill('garden');
 await studio.locator('#live-toggle').click();
 await studio.waitForFunction(()=>!(document.querySelector('#copy-fast-stage-url') as HTMLButtonElement).disabled);
 await studio.locator('#copy-fast-stage-url').click();
 await studio.waitForFunction(()=>String((window as any).copied).includes('flat-stage.html'));
 const copied=await studio.evaluate(()=>(window as any).copied);
 assert.equal(copied.includes('layoutSync'),false);
 await studio.locator('#copy-stage-url').click();
 await studio.waitForFunction(()=>String((window as any).copied).includes('/stage.html'));
 assert.equal(await studio.evaluate(()=>(window as any).copied),copied.replace('/flat-stage.html','/stage.html'));
 assert.equal(errors.length,0,JSON.stringify(errors));
 console.log('PASS: Pages fast output, two controlled Twitch rooms, one direct connection each, shared live chat/emotes, moderation, scoped cues, invalid hash teardown, actual Studio copy');
}finally{await browser.close();}
