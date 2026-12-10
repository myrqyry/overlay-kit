// Actual Web Audio audition + live event overlay queue through Chromium.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-event-chimes-smoke',server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 const page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await context.addInitScript(()=>{
  const Native=window.AudioContext;
  window.audioProbe={contexts:0,voices:[],ended:0,closed:0};
  window.AudioContext=class extends Native{
   constructor(...args){super(...args);window.audioProbe.contexts++;}
   createBufferSource(){
    const source=super.createBufferSource(),start=source.start.bind(source);
    source.start=(...args)=>{
     const pcm=source.buffer.getChannelData(0);let peak=0;
     for(const sample of pcm)peak=Math.max(peak,Math.abs(sample));
     window.audioProbe.voices.push({duration:source.buffer.duration,peak,state:this.state});
     return start(...args);
    };
    source.addEventListener('ended',()=>window.audioProbe.ended++);
    return source;
   }
   close(){window.audioProbe.closed++;return super.close();}
  };
  localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:false,avatars:false,events:true}));
 });
 await page.goto(server.resolvedUrls.local[0]+'?eventSound=bell&eventVolume=35');
 await page.locator('#edit-events').click();
 await page.locator('#events-preview[data-preview-ready=true]').waitFor();
 await page.locator('#search-options').fill('Alert chime');
 await page.locator('#opt-eventSound').selectOption('arcade');
 await page.locator('#event-audition').click();
 await page.locator('#event-audition-status').getByText('Chime played',{exact:true}).waitFor();
 await page.waitForFunction(()=>window.audioProbe.ended===1);
 const result=await page.evaluate(()=>window.audioProbe);
 assert.equal(result.contexts,1);assert.equal(result.voices.length,1);
 assert.equal(result.voices[0].state,'running');assert.ok(result.voices[0].peak>.05&&result.voices[0].peak<=.8);
 assert.ok(result.voices[0].duration<1);
 const frame=page.frameLocator('#events-preview');
 await page.locator('#inspector-test').click();
 await page.locator('#send-sample').click();
 await page.waitForTimeout(800);
 assert.equal(await frame.locator('body').evaluate(()=>window.audioProbe.contexts),0);
 await page.locator('#inspector-design').click();
 await page.locator('#opt-eventSound').selectOption('off');
 await page.locator('#event-audition').click();
 await page.locator('#event-audition-status').getByText('Muted by sound or volume setting',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.audioProbe.voices.length),1);
 const url=new URL(await page.locator('#events-url').evaluate(el=>el.href));
 assert.equal(url.searchParams.get('eventSound'),null);
 // A real browser source (not the preview) plays only after user activation.
 const source=await context.newPage();
 source.on('pageerror',e=>errors.push(e.message));
 await source.goto(server.resolvedUrls.local[0]+'events.html?live=0');
 const sourceResult=await source.evaluate(async()=>{
  const {createEventOverlay}=await import('/src/events.ts');
  const root=document.createElement('div');document.body.append(root);
  const overlay=createEventOverlay(root,{sound:'auto',volume:35,durationMs:1000,exit:'none',overrides:[{kind:'follow',settings:{sound:'off'}}]});
  window.testOverlay=overlay;
  const button=document.createElement('button');button.textContent='Unlock test source';button.id='unlock-test-source';document.body.append(button);
  button.addEventListener('click',()=>void overlay.unlockAudio().then(ready=>button.dataset.ready=String(ready)));
  return window.audioProbe.contexts;
 });
 assert.equal(sourceResult,0);
 await source.locator('#unlock-test-source').click();
 await source.locator('#unlock-test-source[data-ready=true]').waitFor();
 await source.evaluate(()=>{
  const signal=(id,type)=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden'},event:{id,type,occurredAtMs:1,receivedAtMs:1}});
  window.testOverlay.receive(signal('raid','raid'));window.testOverlay.receive(signal('raid','raid'));window.testOverlay.receive(signal('follow','follow'));window.testOverlay.receive(signal('cheer','cheer'));
 });
 assert.equal(await source.evaluate(()=>window.audioProbe.voices.length),1);
 await source.waitForFunction(()=>document.querySelector('body > div .overlay-event-alert[data-event-type=follow]'));
 assert.equal(await source.evaluate(()=>window.audioProbe.voices.length),1);
 await source.waitForFunction(()=>document.querySelector('body > div .overlay-event-alert[data-event-type=cheer]'));
 assert.equal(await source.evaluate(()=>window.audioProbe.voices.length),2);
 await source.evaluate(()=>window.testOverlay.dispose());
 await source.waitForFunction(()=>window.audioProbe.closed===1);
 assert.deepEqual(errors,[]);
 console.log({audition:result.voices[0],previewSilent:true,muted:true,liveQueueVoices:2,contextClosed:true});
}finally{await browser?.close();await server.close();}
