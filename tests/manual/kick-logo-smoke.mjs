import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {preview} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const server=await preview({root,preview:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:720}}),requests=[],errors=[];
 page.on('request',r=>requests.push(r.url()));page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]);
 await page.locator('#edit-chat').click();
 await page.locator('#live-platform-trigger').click();
 const logo=page.locator('#live-platform-menu button[data-platform=kick] .overlay-service-badge');
 const verify=async badge=>{
  const data=await badge.evaluate(e=>({viewBox:e.querySelector('svg').getAttribute('viewBox'),path:e.querySelector('path').getAttribute('d'),fill:getComputedStyle(e.querySelector('path')).fill,background:getComputedStyle(e).backgroundColor,rect:e.getBoundingClientRect().width}));
  assert.equal(data.viewBox,'0 0 26 26');assert.equal(data.path,'M1 0H9.76711V5.79452H12.589V2.82193H15.5616V0H24.1781V8.61645H21.3561V11.589H18.3836V14.411H21.3561V17.3836H24.1781V26H15.5616V23.1781H12.589V20.2055H9.76711V26H1V0Z');
  assert.equal(data.fill,'rgb(83, 252, 24)');assert.ok(data.rect>0);return data;
 };
 const menu=await verify(logo);
 await page.locator('#live-platform-menu button[data-platform=kick]').click();
 const trigger=await verify(page.locator('#live-platform-trigger .overlay-service-badge'));
 const frame=page.frameLocator('#chat-preview');
 await page.locator('#send-burst').evaluate(e=>e.click());
 const badge=frame.locator('.overlay-service-badge[data-platform=kick]').first();await badge.waitFor();
 const chat=await verify(badge);
 assert.deepEqual(requests.filter(u=>u.includes('kick-logo-k.svg')),[]);
 assert.deepEqual(errors,[]);
 console.log('PASS: official inline Kick mark in built menu, picker, chat',JSON.stringify({menu:menu.rect,trigger:trigger.rect,chat:chat.rect,fill:chat.fill,background:chat.background}));
}finally{await browser?.close();await new Promise(r=>server.httpServer.close(r));}
