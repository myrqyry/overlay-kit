import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-emote-recovery',server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try{
 await server.listen();const base=server.resolvedUrls.local[0];
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().url()===base+'recovery-fixture'?r.fulfill({contentType:'text/html',body:'<!doctype html><html><body><div id="chips"></div><div id="menu" hidden></div></body></html>'}):r.request().url().startsWith(base)?r.continue():r.abort());
 await page.goto(base+'recovery-fixture');await page.clock.install();
 await page.evaluate(async()=>{
  const {connectBrowserLiveSource}=await import('/src/browser-direct-source.ts');
  const {createLiveSourceChips}=await import('/demo/live-source-chips.ts');
  const selection={platform:'twitch',channel:'garden'};
  const chips=createLiveSourceChips({root:document.querySelector('#chips'),menu:document.querySelector('#menu'),onAction(){},onSelect(){}});
  const a={id:'a',code:'A',url:'https://example.invalid/a.png',provider:'7tv',zeroWidth:false};
  const b={id:'b',code:'B',url:'https://example.invalid/b.png',provider:'bttv',zeroWidth:false};
  let loads=0,connections=0,closed=0,latest={},status,getEmotes,deliver;
  const messages=[];
  const source={connect(opts){connections++;getEmotes=opts.getEmotes;deliver=opts.onEvent;opts.onStateChange('connected');return {close(){closed++;}};},
   async emotes(){loads++;return loads===1?{emotes:{A:a},complete:false,providers:[{provider:'bttv',scope:'channel',ok:false,count:0}]}:{emotes:{A:a,B:b},complete:true};}};
  const handle=connectBrowserLiveSource(event=>{if(event.type==='message')messages.push(event.message.id);},s=>{status=s;chips.render([selection],new Map([['twitch:garden',s]]),null,new Set());},undefined,selection,source);
  window.fixture={snapshot:()=>({loads,connections,closed,status,art:Object.keys(getEmotes()),messages:[...messages]}),message:id=>deliver({type:'message',platform:'twitch',timestamp:Date.now(),message:{id,platform:'twitch',timestamp:Date.now(),user:{platform:'twitch',id:'viewer',username:'viewer'},text:'hi',fragments:[{type:'text',text:'hi'}]}}),dispose:()=>{handle.dispose();chips.dispose();}};
 });
 await page.waitForFunction(()=>window.fixture.snapshot().status.emotes==='degraded');
 const chip=page.locator('.live-source-chip');
 assert.match(await chip.getAttribute('title'),/BTTV channel.*retrying automatically/);
 await page.evaluate(()=>window.fixture.message('before'));
 assert.deepEqual((await page.evaluate(()=>window.fixture.snapshot())).art,['A']);
 await page.clock.fastForward(18000);
 await page.waitForFunction(()=>window.fixture.snapshot().status.emotes==='ready');
 await page.evaluate(()=>window.fixture.message('after'));
 const result=await page.evaluate(()=>window.fixture.snapshot());
 assert.deepEqual(result.art,['A','B']);assert.equal(result.connections,1);assert.equal(result.loads,2);
 assert.deepEqual(result.messages,['twitch:garden:before','twitch:garden:after']);
 assert.match(await chip.getAttribute('title'),/Emotes: ready/);
 await page.evaluate(()=>window.fixture.dispose());
 await page.clock.fastForward(600000);
 const end=await page.evaluate(()=>window.fixture.snapshot());
 assert.equal(end.loads,2);assert.equal(end.closed,1);assert.deepEqual(errors,[]);
 console.log('PASS real Chromium browser adapter: degraded provider tooltip, automatic recovery, retained emotes, continuous messages, no reconnect, disposal');
}finally{await browser?.close();await server.close();}
