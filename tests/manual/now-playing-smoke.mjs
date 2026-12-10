// Real Chromium, local HTTP host and private D-Bus MPRIS fixture.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createLiveServer} from '../../server/http.ts';
import {readLinuxSystemMedia} from '../../server/system-media.ts';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const fixture=spawn('/usr/bin/python3',[resolve(root,'tests/manual/system-media-mpris-smoke.py'),'--serve'],{stdio:['ignore','pipe','inherit']});
let host,browser;
try{
 const [ready]=await once(fixture.stdout,'data');assert.match(String(ready),/ready/);
 host=await createLiveServer({port:0,restore:false,root:process.env.NOW_PLAYING_BUILD??resolve(root,'dist-demo'),systemMedia:readLinuxSystemMedia});
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:600,height:650}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(host.address+'/now-playing.html?setup=1');
 await page.locator('.np-title').getByText('<Literal title>',{exact:true}).waitFor();
 assert.equal(await page.locator('.np-title').evaluate(e=>e.children.length),0);
 if(process.env.NOW_PLAYING_TEST_ARTWORK){
  await page.waitForFunction(()=>{const image=document.querySelector('.np-artwork');return image?.naturalWidth===192&&image.naturalHeight===144;});
  assert.equal(await page.locator('.np-artwork').isVisible(),true);
  await page.locator('#np-artwork').uncheck();
 }
 await page.locator('#np-player').selectOption('org.mpris.MediaPlayer2.overlay_fixture');
 await page.locator('#np-style').selectOption('minimal');
 await page.locator('#np-progress').uncheck();
 const url=await page.locator('#np-url').inputValue();
 assert.equal(new URL(url).searchParams.get('player'),'org.mpris.MediaPlayer2.overlay_fixture');
 const source=await browser.newPage({viewport:{width:320,height:120}});
 source.on('pageerror',e=>errors.push(e.message));
 await source.goto(url);await source.locator('.np-title').getByText('<Literal title>',{exact:true}).waitFor();
 assert.equal(await source.locator('#np-setup').isVisible(),false);
 assert.equal(await source.locator('.np-time').isVisible(),false);
 if(process.env.NOW_PLAYING_TEST_ARTWORK){
  assert.equal(new URL(url).searchParams.get('artwork'),'0');
  assert.equal(await source.locator('.np-artwork').isVisible(),false);
 }
 assert.equal(await source.locator('#now-playing').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
 assert.equal(await source.locator('#now-playing').evaluate(e=>e.scrollWidth<=e.clientWidth),true);
 const full=await browser.newPage({viewport:{width:600,height:180}});
 await full.goto(host.address+'/now-playing.html');
 await full.locator('.np-title').getByText('<Literal title>',{exact:true}).waitFor();
 assert.equal(await full.locator('.np-elapsed').textContent(),'0:07 / 2:00');
 if(process.env.NOW_PLAYING_TEST_ARTWORK)await full.waitForFunction(()=>document.querySelector('.np-artwork')?.naturalWidth===192);

 assert.ok(Math.abs(await full.locator('progress').evaluate(e=>e.value)-7/120)<1e-8);
 fixture.kill();await once(fixture,'exit');
 await full.locator('#now-playing').waitFor({state:'hidden',timeout:8000});
 await source.locator('#now-playing').waitFor({state:'hidden',timeout:8000});
 assert.equal(await full.locator('.np-artwork').getAttribute('src'),null);
 assert.deepEqual(errors,[]);
 console.log('Now playing: real MPRIS → HTTP → Chromium, exact text, progress, selection, URL, transparent style, narrow viewport, removal — passed');
}finally{await browser?.close();await host?.close();if(fixture.exitCode===null&&fixture.signalCode===null)fixture.kill();}
