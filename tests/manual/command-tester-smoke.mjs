import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-command-tester',server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try{
 await server.listen();const base=server.resolvedUrls.local[0];
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
 page.setDefaultTimeout(4500);
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().url().startsWith(base)||r.request().url().startsWith('data:')?r.continue():r.abort());
 await page.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:true,chat:true,avatars:false,events:false})));
 await page.goto(base+'?ttl=120');await page.locator('#edit-wall').click();await page.locator('#wall-preview[data-preview-ready=true]').waitFor();
 await page.locator('#search-options').fill('Commands and channel events');
 const rules=page.locator('#opt-wallTriggerRules'),urlBefore=await page.locator('#wall-url').getAttribute('href');
 const before=await rules.inputValue(),select=page.locator('#wall-command-test-select');
 assert.equal(await select.locator('optgroup[label="Built-in Wall actions"] option').count(),22);
 const play=page.locator('#wall-command-test-play'),stop=page.locator('#wall-command-test-stop');
 await page.evaluate(()=>{
  const frame=document.querySelector('#wall-preview');window.originalWallFrame=frame.contentDocument;
  frame.contentWindow.postMessage({type:'overlay-kit-simulated-chat',message:{id:'retained-emote',sourceId:'preview:simulator',timestamp:Date.now(),user:{name:'Fox',badges:[]},parts:[{type:'emote',emote:{id:'smile',code:'smile',url:new URL('assets/smile.svg',location.href).href,overlays:[],modifiers:[]}}]}},location.origin);
 });
 await page.frameLocator('#wall-preview').locator('[data-wall-item]').first().waitFor({state:'attached'});
 await page.evaluate(()=>{window.originalWallItem=document.querySelector('#wall-preview').contentDocument.querySelector('[data-wall-item]');});
 await select.selectOption('builtin:pyramid');await play.click();
 let frame=page.frameLocator('#wall-preview');
 await frame.locator('.overlay-trigger-scene[data-effect=pyramid]').waitFor({state:'attached'});
 assert.equal(await frame.locator('[data-spectacle-role=pyramid]').count(),28);
 assert.equal(await page.locator('#wall-command-test-frame').count(),0);
 assert.equal(await page.frameLocator('#chat-preview').locator('.overlay-trigger-scene').count(),0);
 await stop.click();await frame.locator('.overlay-trigger-scene').waitFor({state:'detached'});
 await select.selectOption('builtin:text');
 const argument=page.locator('#wall-command-test-text');
 await argument.fill('A!');assert.ok(await play.isDisabled());await argument.fill('HI');await play.click();
 await frame.locator('.overlay-trigger-scene[data-effect=text]').waitFor({state:'attached'});
 assert.equal(await frame.locator('[data-spectacle-role=text]').count(),20);
 await play.click();await frame.locator('.overlay-trigger-scene[data-effect=text]').waitFor({state:'attached'});
 assert.equal(await frame.locator('[data-spectacle-role=text]').count(),20);
 // Exercise every built-in through the actual selector and synthetic command.
 const builtins=await select.locator('optgroup[label="Built-in Wall actions"] option').evaluateAll(es=>es.map(e=>e.value));
 for(const value of builtins){
  const effect=value.slice('builtin:'.length);
  await select.selectOption(value);await play.click();
  await frame.locator('.overlay-trigger-scene[data-effect="'+effect+'"]').waitFor({state:'attached'});
  await frame.locator('.overlay-spectacle-path[data-artwork=ready]').first().waitFor({state:'attached'});
  await stop.click();
  await frame.locator('.overlay-trigger-scene').waitFor({state:'detached'});
 }
 assert.ok(await page.evaluate(()=>window.originalWallFrame===document.querySelector('#wall-preview').contentDocument&&window.originalWallItem.isConnected),'same document and existing emote');
 assert.equal(await rules.inputValue(),before);assert.equal(await page.locator('#wall-url').getAttribute('href'),urlBefore);
 await rules.fill('!custom -> fireworks @broadcaster cd:60s sound:off art:emotes 6s\n!ordinary -> pulse @mods cd:60s 8s');await rules.dispatchEvent('change');
 await select.selectOption('rule:!custom');await play.click();
 await frame.locator('.overlay-trigger-scene[data-effect=fireworks]').waitFor({state:'attached'});
 assert.equal(await frame.locator('[data-spectacle-role=rocket]').count(),1);
 // An ordinary configured cue supersedes an audition; Stop must not clear it.
 await page.evaluate(()=>document.querySelector('#wall-preview').contentWindow.postMessage({type:'overlay-kit-trigger-preview',kind:'command',key:'!ordinary'},location.origin));
 await frame.locator('#overlay-root[data-trigger-effect=pulse]').waitFor();
 await stop.click();
 assert.equal(await frame.locator('#overlay-root').getAttribute('data-trigger-effect'),'pulse');
 await play.click();
 await frame.locator('.overlay-trigger-scene[data-effect=fireworks]').waitFor({state:'attached'});
 await stop.click();
 await frame.locator('#overlay-root[data-trigger-effect=pulse]').waitFor();
 // A second ordinary command remains subject to its original cooldown.
 await page.evaluate(()=>document.querySelector('#wall-preview').contentWindow.postMessage({type:'overlay-kit-trigger-preview',kind:'command',key:'!ordinary'},location.origin));
 const scene=frame.locator('.overlay-trigger-scene[data-effect=pulse]');
 await scene.evaluate(e=>e.dataset.testSentinel='ordinary');
 await page.waitForTimeout(100);
 assert.equal(await scene.getAttribute('data-test-sentinel'),'ordinary');
 await play.click();await frame.locator('.overlay-trigger-scene[data-effect=fireworks]').waitFor({state:'attached'});
 await page.locator('#edit-chat').click();
 await frame.locator('.overlay-trigger-scene[data-effect=fireworks]').waitFor({state:'detached'});
 await page.locator('#search-options').fill('Commands and channel events');
 const chatRules=page.locator('#opt-chatTriggerRules');await chatRules.fill('!test -> pulse @mods 4s');await chatRules.dispatchEvent('change');
 await page.locator('#chat-command-test-select').selectOption('rule:!test');await page.locator('#chat-command-test-play').click();
 await page.frameLocator('#chat-preview').locator('#overlay-root[data-trigger-effect=pulse]').waitFor({state:'attached'});
 await page.locator('#chat-command-test-stop').click();
 assert.equal(await page.locator('#chat-command-test-frame').count(),0);
 await page.frameLocator('#chat-preview').locator('[data-trigger-effect]').waitFor({state:'detached'});
 assert.deepEqual(errors,[]);
 console.log('PASS 22 choices, command path, custom text, replay, stop, custom rule, Chat reuse, unchanged saved rules and main canvas reuse and other preview isolation');
}finally{await browser?.close();await server.close();}
