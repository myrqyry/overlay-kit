// Download from the built Studio, close the host, and run the real local file
// using controlled anonymous IRC. No account credentials or user OBS profile.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {createLiveServer} from '../../server/http';
const fast=process.argv.includes('--fast');
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const dir=mkdtempSync(join(tmpdir(),'overlay-portable-stage-'));
let host:Awaited<ReturnType<typeof createLiveServer>>|undefined,browser:any;
try{
 host=await createLiveServer({port:0,root:resolve(root,'dist-demo'),restore:false,configPath:join(dir,'channels.json'),oauthFile:join(dir,'oauth.json'),source:{connect(input){input.onStateChange?.('connected');return {close(){}};},emotes:async()=>({complete:true,emotes:{}})},cosmetics:()=>({resolve:async()=>null})});
 const base=host.address+'/';
 assert.equal((await fetch(base+'api/live/connect',{method:'POST',headers:{Origin:host.address,'Content-Type':'application/json'},body:JSON.stringify({platform:'twitch',channel:'garden'})})).status,200);
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true}),studio=await ctx.newPage(),errors:string[]=[];
 studio.on('pageerror',(e:Error)=>errors.push(e.message));
 await studio.addInitScript({content:"localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:true,chat:true,avatars:true,events:true}));"});
 await studio.goto(base);
 await studio.waitForFunction(()=>!new URL((document.querySelector('#chat-url') as HTMLAnchorElement).href).searchParams.has('live'));
 await studio.locator('#edit-chat').click();
 await studio.locator('#opt-font').evaluate((el:HTMLInputElement)=>{el.value='36';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await studio.locator('#composite-preview').click();
 await studio.locator('#arrange-stage').click();
 await studio.locator('#stage-format').selectOption('portrait');
 await studio.locator('#stage-layer').selectOption('chat');
 await studio.locator('#stage-width').fill('40');await studio.locator('#stage-width').press('Tab');
 await studio.locator('#stage-x').fill('60');await studio.locator('#stage-x').press('Tab');
 await studio.locator('#stage-front').click();
 await studio.locator('#stage-cues-open').click();
 await studio.locator('#stage-cue-group').fill('7');await studio.locator('#stage-cue-all').click();
 await studio.locator('#stage-cue-advanced summary').click();
 await studio.locator('#stage-cue-rules').fill('!hype -> confetti @mods 8s');
 await studio.locator('#stage-cue-apply').click();
 const pending=studio.waitForEvent('download');
 await studio.locator(fast?'#download-fast-stage-html':'#download-stage-html').click();
 const download=await pending;assert.equal(download.suggestedFilename(),fast?'overlay-kit-fast-stage-portrait.html':'overlay-kit-stage-portrait.html');
 const file=join(dir,download.suggestedFilename());await download.saveAs(file);
 const html=readFileSync(file,'utf8');assert.ok(html.includes('source=twitch%3Agarden'));assert.ok(html.includes('font=36'));assert.ok(!html.includes(base));
 await ctx.close();await host.close();host=undefined;

 const local=await browser.newContext({viewport:{width:720,height:1280}});
 const page=await local.newPage(),requests:string[]=[],sockets:any[]=[];
 page.on('pageerror',(e:Error)=>errors.push(e.message));page.on('request',(r:any)=>requests.push(r.url()));
 const art=readFileSync(resolve(root,'public/assets/smile.svg'));
 await local.route(/^https:\/\//,async(r:any)=>r.fulfill(r.request().url().includes('static-cdn.jtvnw.net/emoticons/')?{contentType:'image/svg+xml',body:art}:{status:200,contentType:'application/json',body:'{}'}));
 await local.routeWebSocket(/wss:\/\/irc-ws\.chat\.twitch\.tv/,(ws:any)=>{
  ws.onMessage((m:unknown)=>{if(String(m).includes('JOIN #garden')){
   sockets.push(ws);ws.send('@emote-only=0 :tmi.twitch.tv ROOMSTATE #garden\r\n');
  }});
 });
 await page.goto(pathToFileURL(file).href);
 await page.locator('[data-portable-stage=portrait]').waitFor();
 const layer=(view:string)=>fast?page.locator('[data-layer-view='+view+']'):page.frameLocator('iframe[data-view='+view+']').locator('#overlay-root');
 for(const view of ['wall','chat','avatars','events'])await layer(view).locator('xpath=self::*[@data-cue-transport="stage"]').waitFor({timeout:15000});
 assert.equal(await page.locator('iframe').count(),fast?0:4);
 assert.equal(await page.locator(fast?'.stage-layer-surface[data-view=chat]':'iframe[data-view=chat]').evaluate((el:HTMLElement)=>el.style.left),'60%');
 assert.equal(await page.locator(fast?'.stage-layer-surface[data-view=chat]':'iframe[data-view=chat]').evaluate((el:HTMLElement)=>el.style.width),'40%');
 assert.equal(await page.locator(fast?'.stage-layer-surface[data-view=chat]':'iframe[data-view=chat]').evaluate((el:HTMLElement)=>el.style.zIndex),'4');
 for(let i=0;i<100&&sockets.length<1;i++)await new Promise(r=>setTimeout(r,100));
 assert.equal(sockets.length,1);
 for(const ws of sockets)ws.send('@id=stage-fixture;display-name=Viewer;user-id=42;color=#FF0000;emotes=25:0-4;tmi-sent-ts='+Date.now()+' :viewer!viewer@viewer.tmi.twitch.tv PRIVMSG #garden :Kappa\r\n');
 const row=layer('chat').locator('.overlay-chat-message').filter({hasText:'Viewer'});
 await row.waitFor();assert.equal(await row.evaluate((el:HTMLElement)=>getComputedStyle(el).fontSize),'36px');
 await layer('wall').locator('.overlay-wall-item').waitFor();
 // Same normalized moderator command reaches the actual Wall authority.
 for(const ws of sockets)ws.send('@id=stage-command;display-name=Moderator;user-id=43;mod=1;badges=moderator/1;color=#FF0000;tmi-sent-ts='+Date.now()+' :moderator!moderator@moderator.tmi.twitch.tv PRIVMSG #garden :!hype\r\n');
 for(const [view,effect] of [['wall','confetti'],['chat','spotlight'],['avatars','confetti'],['events','pulse']])await layer(view).locator('xpath=self::*[@data-trigger-effect="'+effect+'"]').waitFor({timeout:10000});
 for(const ws of sockets)ws.send('@target-msg-id=stage-fixture :tmi.twitch.tv CLEARMSG #garden :Kappa\r\n');
 await row.filter({hasText:'Kappa'}).waitFor({state:'detached'});
 assert.deepEqual(errors,[]);
 assert.deepEqual(requests.filter(r=>r.startsWith('file:')||r.startsWith(base)),[pathToFileURL(file).href]);
 console.log('PASS: Studio download, closed host, file:// four-layer stage, portrait geometry, chat font, emote, moderator choreography, no additional local files. Direct sockets:',sockets.length,'bytes:',html.length);
 if(fast){
  const emptyFile=join(dir,'empty-fast.html');
  const manifest={version:1,format:'landscape',layers:[{view:'chat',query:'live=0&font=36&stageCues=1',region:{x:0,y:0,width:100,height:100}}]};
  const template=readFileSync(resolve(root,'dist-demo/portable-flat-stage.html'),'utf8');
  const {renderPortableStage}=await import('../../src/portable-stage');
  writeFileSync(emptyFile,renderPortableStage(template,manifest as Parameters<typeof renderPortableStage>[1]));
  await page.goto(pathToFileURL(emptyFile).href);
  await page.locator('#stage-root[data-compositor=flat]').waitFor();
  assert.equal(await page.locator('[data-layer-view=chat]').count(),1);
  assert.equal(await page.locator('.overlay-chat-message').count(),0);
  assert.equal(sockets.length,1,'Empty selection must not open another room');
 }
 await local.close();
}finally{await browser?.close();await host?.close();rmSync(dir,{recursive:true,force:true});}
