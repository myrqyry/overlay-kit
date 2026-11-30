import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {existsSync,statSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(import.meta.dirname,'../../../neural-field-notes/node_modules/playwright/index.mjs')).href);
const root=resolve('dist-pages'),origin='https://myrqyry.github.io',prefix='/overlay-kit/',nativeFixture=process.env.C7_NATIVE_FIXTURE,channel=nativeFixture?'room':process.env.OVERLAY_SMOKE_CHANNEL??'xqc';
assert.match(channel,/^[a-z0-9_]{1,25}$/);
const dir=await mkdtemp(resolve(tmpdir(),'overlay-download-'));
let browser,native;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),errors=[];
 await ctx.route(origin+prefix+'**',async r=>{
  const path=new URL(r.request().url()).pathname.slice(prefix.length)||'index.html',local=resolve(root,path);
  if(!local.startsWith(root+'/')||!existsSync(local)||!statSync(local).isFile())return r.fulfill({status:404,body:'missing'});
  const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain'}[extname(local)];
  return r.fulfill({path:local,contentType:mime});
 });
 const editor=await ctx.newPage();
 if(nativeFixture){
  const pageSession=await ctx.newCDPSession(editor);
  const {targetInfo}=await pageSession.send('Target.getTargetInfo');
  const cdp=await browser.newBrowserCDPSession();
  for(const name of ['local-network-access','loopback-network','local-network']){
   try{await cdp.send('Browser.setPermission',{permission:{name},setting:'granted',origin,browserContextId:targetInfo.browserContextId});}catch{}
  }
 }
 editor.on('pageerror',e=>errors.push(e.message));
 await editor.goto(origin+prefix+'?sharedChat=0');
 await editor.waitForFunction(()=>document.querySelector('#live-status')?.textContent?.includes('Browser-direct'));
 const nativeRequests=[],providerSockets=[];
 editor.on('request',r=>{if(r.url().includes('127.0.0.1:5220/events?'))nativeRequests.push(r.url());});
 editor.on('websocket',w=>providerSockets.push(w.url()));
 if(nativeFixture){
  // No bridge at first (run in an isolated loopback namespace).
  await editor.waitForTimeout(2000);
  assert.equal(await editor.locator('#native-source-preferences').isVisible(),false);
 if(nativeFixture){
  native=spawn(nativeFixture,['--serve-browser-fixture'],{env:{...process.env,QT_QPA_PLATFORM:'offscreen',C7_DISCOVERY_FIXTURE_PORT:'5220'}});
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Native fixture did not start')),8000);
   let output='';native.stdout.on('data',chunk=>{output+=chunk; if(output.includes('FIXTURE_READY 5220')){clearTimeout(timer);resolve();}});
   native.once('exit',()=>{clearTimeout(timer);reject(Error('Native fixture exited'));});
  });
 }

  await editor.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await editor.locator('#native-source-preferences').waitFor({state:'visible'});
  await editor.locator('#native-shared-channel').selectOption('twitch:room');
  await editor.locator('#add-native-channel').click();
  await editor.locator('#pair-native-html').check();
 }else{
  await editor.locator('#live-channel').fill(channel);
  await editor.locator('#live-toggle').click();
 }
 assert.equal(await editor.locator('#live-preview-enabled').isChecked(),false);
 await editor.waitForTimeout(500);
 assert.deepEqual(nativeRequests,[]);assert.deepEqual(providerSockets,[]);
 if(nativeFixture){
  await editor.locator('#live-preview-enabled').check();
  await editor.locator('.live-source-chip[data-provider=chatterino] .live-status-dot[data-state=connected]').waitFor();
  assert.equal(await editor.locator('.live-source-chip-provider').first().textContent(),'Chatterino');
  assert.ok(nativeRequests.length>0);
  assert.deepEqual(providerSockets,[]);
  await editor.locator('#live-preview-enabled').uncheck();
  await editor.locator('.live-source-chip .live-status-dot[data-state=idle]').first().waitFor();
  console.log('PASS: absent integration hidden, catalog appears on detection, selection does not connect, preview uses Chatterino and can be stopped');
 }

 await editor.waitForFunction(c=>document.querySelector('#chat-url')?.getAttribute('href')?.includes('source=twitch%3A'+c),channel);
 await editor.locator('#edit-chat').click();
 const size=editor.locator('[data-option-key="font"] input');
 await size.evaluate(el=>{el.value='32';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await editor.locator('#edit-chat').hover();
 const downloadPromise=editor.waitForEvent('download',{timeout:nativeFixture?8000:30000});
 await editor.locator('[data-download-view="chat"]').click();
 const download=await downloadPromise.catch(async e=>{console.error('Download feedback:',await editor.locator('#status').textContent(),errors);throw e;});
 assert.equal(download.suggestedFilename(),'overlay-kit-chat.html');
 const file=resolve(dir,download.suggestedFilename());await download.saveAs(file);
 const contents=await readFile(file,'utf8');
 assert.ok(contents.includes('source=twitch%3A'+channel));
 assert.ok(contents.includes('font=32'));
 if(nativeFixture){
  assert.match(contents,/nativeLocal=/);
  assert.ok(!contents.includes('a'.repeat(64)),'Master token must not be exported');
 }
 await editor.close();await ctx.close();
 const local=await browser.newContext(),source=await local.newPage();source.on('pageerror',e=>errors.push(e.message));
 const requests=[];source.on('request',r=>{if(r.url().startsWith('file:')||r.url().startsWith(origin+prefix))requests.push(r.url());});
 await source.goto(pathToFileURL(file).href);
 await source.locator('.overlay-chat-message[data-message-id^="twitch:'+channel+':"]').first().waitFor({timeout:40000});
 assert.deepEqual(requests,[pathToFileURL(file).href]);assert.deepEqual(errors,[]);
 if(nativeFixture)assert.ok((await source.locator('.overlay-chat-message').allTextContents()).some(v=>v.includes('Chatterino native bridge browser fixture')));
 console.log('PASS: editor download with real current settings and channel, opens independently as single local file and renders live chat');
}finally{await browser?.close();if(native&&native.exitCode===null)native.kill('SIGTERM');await rm(dir,{recursive:true,force:true});}
