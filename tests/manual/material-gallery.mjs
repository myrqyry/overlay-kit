// Render actual event cards through the built-in renderer and style registry.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-material-gallery',server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
 await page.goto(server.resolvedUrls.local[0]+'events.html?live=0');
 await page.evaluate(async()=>{
  const {createEventOverlay}=await import('/src/events.ts');
  const {createEngagementWidget}=await import('/src/engagement-widget.ts');
  const {createEventMaterial}=await import('/src/event-appearance.ts');
  document.body.replaceChildren();document.body.style.cssText='background:linear-gradient(120deg,#1a292e,#394454 55%,#41364c);height:auto;min-height:100vh;overflow:auto;color:white;font:14px system-ui;padding:24px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;align-content:start';
  const now=Date.now();
  for(const style of ['chat-paper','phosphor','cut-paper','ink-wash','holo-foil','soft']){
    const cell=document.createElement('section');cell.style.cssText='position:relative;min-width:0;height:425px;border:1px solid #ffffff25;border-radius:12px;background:#ffffff06;overflow:hidden;';
    const label=document.createElement('div');label.textContent=style;label.style.cssText='position:absolute;top:10px;left:14px;color:#cfd9df;font:600 13px system-ui;text-transform:uppercase;letter-spacing:.1em;';cell.append(label);document.body.append(cell);
    const alertHost=document.createElement('div');alertHost.style.cssText='position:relative;height:175px;margin-top:24px;';cell.append(alertHost);
    const a=createEventOverlay(alertHost,{style,motion:'none',exit:'none',durationMs:30000,fontSize:30,showQuote:true});
    a.receive({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden'},event:{type:'raid',id:'raid',occurredAtMs:now,receivedAtMs:now},actor:{platform:'twitch',username:'Mossy'},measurements:{count:42}});
    const widgetHost=document.createElement('div');widgetHost.style.cssText='position:relative;height:210px;';cell.append(widgetHost);createEventMaterial(widgetHost).configure(style);
    const widget=createEngagementWidget(widgetHost,{poll:true,position:'top'});
    widget.receive({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelId:'1',channelName:'garden'},event:{type:'poll',id:'poll',occurredAtMs:now,receivedAtMs:now},engagement:{kind:'poll',phase:'progress',id:'p',title:'Next game?',choices:[{id:'a',title:'EarthBound',votes:7},{id:'b',title:'Rez',votes:3}]}});
  }
 });
 const evidence=await page.evaluate(()=>{
  const styles=['chat-paper','phosphor','cut-paper','ink-wash','holo-foil','soft'];
  return styles.map(style=>{
   const hosts=Array.from(document.querySelectorAll('[data-event-material="'+style+'"]'));
   const alert=hosts[0].querySelector('.overlay-event-alert'),poll=hosts[1].querySelector('.overlay-engagement-card'),backing=alert.querySelector('.overlay-event-backing'),p=poll.querySelector('progress');
   return {style,alertFilter:getComputedStyle(alert).filter,backingFilter:getComputedStyle(backing).filter,
    heading:getComputedStyle(alert.querySelector('.overlay-event-heading')).color,
    fill:getComputedStyle(p).getPropertyValue('--material-fill').trim(),
    paperClip:getComputedStyle(backing,'::after').clipPath,
    inkClip:getComputedStyle(alert,'::before').clipPath,foilFilter:getComputedStyle(alert,'::after').filter,
    texture:getComputedStyle(alert,'::before').backgroundImage,background:getComputedStyle(alert).backgroundImage};
  });
 });
 assert.ok(evidence.every(e=>e.alertFilter==='none'));
 assert.equal(new Set(evidence.slice(0,5).map(e=>e.fill)).size,5);
 assert.match(evidence[2].backingFilter,/drop-shadow/);assert.match(evidence[2].paperClip,/polygon/);
 assert.match(evidence[3].inkClip,/polygon/);assert.match(evidence[3].texture,/event-pigment-texture|id=.pigment./);
 assert.match(evidence[4].foilFilter,/overlay-wall-foil/);assert.match(evidence[4].background,/linear-gradient/);
 console.log('Verified material-specific palettes, backing-only filters, silhouettes and spectral gradients.');
 await page.screenshot({path:process.env.GALLERY_PATH??'/tmp/overlay-material-gallery.png',fullPage:true});console.log('Gallery captured');
}finally{await browser?.close();await server.close();}
