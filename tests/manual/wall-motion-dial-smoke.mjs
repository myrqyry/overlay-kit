// Real DialKit slider interactions in Studio, live Wall renderer, canonical
// settings/URL/preset/undo, variant isolation and teardown. No live providers.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer,preview} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const dist=process.env.OVERLAY_SMOKE_DIST;
const server=dist?await preview({root,build:{outDir:dist},preview:{host:'127.0.0.1',port:0},logLevel:'error'}):await createServer({root,cacheDir:process.env.TMPDIR?resolve(process.env.TMPDIR,'overlay-dial-smoke-'+process.pid):'node_modules/.vite-wall-dial',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try{
 if(!dist)await server.listen();
 const url=server.resolvedUrls.local[0];
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});const page=await context.newPage();
 const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
 // No external provider or font requests are necessary for this synthetic smoke.
 await context.route('**/*',route=>new URL(route.request().url()).origin===new URL(url).origin?route.continue():route.abort());
 await page.goto(url+'?motion=float&speed=1&distance=24&wallTtl=120&live=0');
 await page.locator('#edit-wall').click();
 await page.locator('#wall-preview[data-preview-ready=true]').waitFor();
 await page.locator('#inspector-test').click();
 await page.locator('#send-sample').click();
 const frame=page.frameLocator('#wall-preview');
 const item=frame.locator('.overlay-wall-item').first();
 await item.waitFor();
 await item.evaluate(el=>{window.dialProof=el;window.dialPackets=[];window.addEventListener('message',e=>{if(e.data?.type==='overlay-kit-preview-settings')window.dialPackets.push(e.data.settings);});});
 const period=()=>item.evaluate(el=>({same:el===window.dialProof,period:parseFloat(el.style.getPropertyValue('--wall-period')),distance:parseFloat(el.style.getPropertyValue('--wall-distance')),motion:el.dataset.motion}));
 assert.deepEqual(await period(),{same:true,period:7,distance:24,motion:'float'});
 const storageKey='myrqyry-overlay-kit-independent-settings-v1';
 const stored=()=>page.evaluate(key=>localStorage.getItem(key),storageKey);
 const link=()=>page.locator('#wall-url').getAttribute('href');
 const baseline=await stored(),baselineLink=await link();
 await page.locator('#inspector-design').click();
 await page.locator('#opt-motion').evaluate(el=>el.closest('details').open=true);
 if(dist)assert.ok(!requests.some(u=>u.includes('/assets/wall-motion-dial-')),'tuner must not load before opening');
 await page.locator('#wall-motion-dial-open').click();
 const panel=page.locator('#wall-motion-dial');
 const speed=panel.getByRole('slider',{name:'Motion speed',exact:true});
 const distance=panel.getByRole('slider',{name:'Travel distance',exact:true});
 await speed.waitFor();
 if(dist)assert.ok(requests.some(u=>/assets\/wall-motion-dial-.*\.js$/.test(u)));
 async function setDial(slider,value){await slider.focus();await slider.press('Enter');const field=slider.locator('input');await field.fill(String(value));await field.press('Enter');}
 async function expectPeriod(speed,distance,motion='float'){
  await item.evaluate((el,{speed,distance,motion})=>new Promise((resolve,reject)=>{
   const start=performance.now();const tick=()=>{if(Math.abs(parseFloat(el.style.getPropertyValue('--wall-period'))-7/speed)<.001&&parseFloat(el.style.getPropertyValue('--wall-distance'))===distance&&el.dataset.motion===motion)resolve();else if(performance.now()-start>3000)reject(Error('Wall motion did not update'));else requestAnimationFrame(tick);};tick();
  }),{speed,distance,motion});
  assert.equal((await period()).same,true);
 }
 await setDial(speed,2);await setDial(distance,80);await expectPeriod(2,80);
 assert.equal(await stored(),baseline);assert.equal(await link(),baselineLink);
 assert.equal(await page.locator('#opt-wallSpeed').inputValue(),'1');
 assert.equal(await page.locator('#wall-motion-dial-apply').isEnabled(),true);
 const admissionCount=await frame.locator('.overlay-wall-item').count();
 await panel.getByRole('combobox',{name:'Emote entrance',exact:true}).selectOption('pop');
 await panel.locator('#wall-motion-dial-sample').click();
 await frame.locator('.overlay-wall-item').last().evaluate((el,oldCount)=>new Promise((resolve,reject)=>{const start=performance.now();const tick=()=>{const items=document.querySelectorAll('.overlay-wall-item');if(items.length>oldCount&&window.dialPackets.at(-1)?.wallEnter==='pop')resolve();else if(performance.now()-start>3000)reject(Error('Test emote did not receive current motion settings'));else requestAnimationFrame(tick);};tick();}),admissionCount);

 // Version B starts from the current committed appearance, not A's draft.
 const version=panel.locator('#wall-dial-variant');await version.selectOption('1');await expectPeriod(1,24);
 await setDial(speed,.5);await expectPeriod(.5,24);
 await version.selectOption('0');await expectPeriod(2,80);
 await panel.locator('#wall-dial-duplicate').click();assert.equal(await version.inputValue(),'2');
 const mode=panel.getByRole('combobox',{name:'Motion path',exact:true});
 await mode.selectOption('gravity');await expectPeriod(2,80,'gravity');
 const gravity=panel.getByRole('slider',{name:'Extra gravity'});await gravity.waitFor();await setDial(gravity,200);
 await item.evaluate(()=>new Promise((resolve,reject)=>{const start=performance.now();const f=()=>{if(window.dialPackets.at(-1)?.wallGravity===200)resolve();else if(performance.now()-start>3000)reject(Error('No gravity update'));else requestAnimationFrame(f);};f();}));
 await mode.selectOption('custom');await panel.getByRole('combobox',{name:'Trajectory',exact:true}).waitFor();
 await panel.getByRole('combobox',{name:'Trajectory',exact:true}).selectOption('arc');
 await panel.getByRole('slider',{name:'Travel duration',exact:true}).waitFor();
 await version.selectOption('0');await expectPeriod(2,80);assert.equal(await gravity.count(),0);
 await panel.locator('#wall-motion-dial-cancel').click();await expectPeriod(1,24);
 assert.equal(await panel.locator('.dialkit-root').count(),0);assert.equal(await stored(),baseline);assert.equal(await link(),baselineLink);
 // Reopen fresh; apply once to normal settings and undo/redo as one edit.
 await page.locator('#wall-motion-dial-open').click();await speed.waitFor();await setDial(speed,2);await setDial(distance,80);await expectPeriod(2,80);
 await panel.locator('#wall-motion-dial-apply').click();await expectPeriod(2,80);
 const settings=JSON.parse(await stored()).wall;assert.equal(settings.wallSpeed,2);assert.equal(settings.wallDistance,80);
 const query=new URL(await link(),url).searchParams;assert.equal(query.get('speed'),'2');assert.equal(query.get('distance'),'80');
 assert.equal(await page.locator('#opt-wallSpeed').inputValue(),'2');assert.equal(await panel.locator('.dialkit-root').count(),0);
 await page.locator('#undo-edit').click();await expectPeriod(1,24);
 await page.locator('#redo-edit').click();await expectPeriod(2,80);
 await page.locator('#open-presets').click();await page.locator('#preset-name').fill('DialKit smoke');await page.locator('#save-preset').click();await page.getByRole('button',{name:'Close presets'}).click();
 await page.locator('#opt-wallSpeed').evaluate(el=>{el.value='1.25';el.dispatchEvent(new Event('change',{bubbles:true}));});await expectPeriod(1.25,80);
 await page.locator('#open-presets').click();await page.locator('#preset-select').selectOption('custom:DialKit smoke');await page.locator('#load-preset').click();await page.getByRole('button',{name:'Close presets'}).click();await expectPeriod(2,80);
 // Switching overlays discards uncommitted tuning and frees controls.
 await page.locator('#wall-motion-dial-open').click();await speed.waitFor();await setDial(speed,3);await expectPeriod(3,80);
 await page.locator('#edit-chat').click();await expectPeriod(2,80);
 assert.equal(await panel.locator('.dialkit-root').count(),0);assert.equal(JSON.parse(await stored()).wall.wallSpeed,2);
 await page.locator('#edit-wall').click();await page.reload();await page.locator('#wall-preview[data-preview-ready=true]').waitFor();
 assert.equal(await page.locator('#opt-wallSpeed').inputValue(),'2');
 assert.equal(await page.locator('#opt-wallDistance').inputValue(),'80');
 // Narrow-screen pointer drag and ordinary editor changes retire the draft.
 await page.setViewportSize({width:390,height:844});await page.locator('#show-settings').click();
 await page.locator('#inspector-design').click();await page.locator('#opt-motion').evaluate(el=>el.closest('details').open=true);
 await page.locator('#wall-motion-dial-open').click();await speed.waitFor();await speed.scrollIntoViewIfNeeded();
 const bounds=await speed.boundingBox();assert.ok(bounds&&bounds.width>150&&bounds.x>=0&&bounds.x+bounds.width<=390);
 const start=Number(await speed.getAttribute('aria-valuenow'));
 await page.mouse.move(bounds.x+bounds.width*.4,bounds.y+bounds.height/2);await page.mouse.down();
 await page.mouse.move(bounds.x+bounds.width*.85,bounds.y+bounds.height/2,{steps:8});await page.mouse.up();
 assert.notEqual(Number(await speed.getAttribute('aria-valuenow')),start);
 assert.equal(JSON.parse(await stored()).wall.wallSpeed,2);
 await page.locator('#opt-wallSpeed').evaluate(el=>{el.value='1.5';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));});
 assert.equal(await panel.locator('.dialkit-root').count(),0);assert.equal(JSON.parse(await stored()).wall.wallSpeed,1.5);
 // Browser sources never load the editor-only dependency.
 const source=await page.context().newPage();const sourceRequests=[];source.on('request',req=>sourceRequests.push(req.url()));
 await source.goto(url+'wall.html?live=0&motion=float');await source.locator('#overlay-root').waitFor();
 assert.equal(await source.locator('.dialkit-root').count(),0);assert.ok(!sourceRequests.some(u=>u.includes('wall-motion-dial')||u.includes('dialkit')));await source.close();
 assert.deepEqual(errors,[]);
 console.log('Wall tuner: real slider values and rendered periods/distance, variant isolation, conditional physics/depth controls, discarded drafts, URL/store/preset commit, one-step undo/redo, reload, mobile pointer drag, source isolation and cleanup passed');
}finally{await browser?.close();if(dist)await new Promise(resolve=>server.httpServer.close(resolve));else await server.close();}
