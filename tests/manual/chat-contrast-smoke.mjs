// Browser smoke for actual computed contrast, late mention updates and RTL isolation.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-chat-contrast-smoke',server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const base=server.resolvedUrls.local[0];
 await page.goto(base+'?background=100&ttl=120&enter=none&timestamps=1');
 await page.locator('#edit-chat').click();
 await page.locator('#chat-preview[data-preview-ready=true]').waitFor();
 const frame=page.frameLocator('#chat-preview');
 const publish=async messages=>page.evaluate(messages=>{
  const channel=new BroadcastChannel('myrqyry-overlay-kit-v1');
  for(const message of messages)channel.postMessage({type:'message',message});
  channel.close();
 },messages);
 const packet=(id,name,color,parts,user={})=>({id,timestamp:Date.now(),platform:'twitch',channelName:'contrast',user:{name,username:id,color,badges:[],...user},parts});
 await publish([packet('writer','מוס','#0000ff',[{type:'text',text:'שלום '},{type:'mention',text:'@viewer',username:'viewer'},{type:'text',text:'! https://example.com/hello'}]),packet('viewer','Viewer','#111111',[{type:'text',text:'hello'}]),packet('paint','Painted','#0000ff',[{type:'text',text:'paint stays unchanged'}],{namePaint:{id:'test',provider:'7tv',color:0xff123456}})]);
 const row=frame.locator('[data-message-id=writer]');await row.waitFor();
 const mention=row.locator('[data-mention]');await mention.waitFor();
 await page.waitForFunction(()=>document.querySelector('#chat-preview').contentDocument.querySelector('[data-message-id=writer] [data-mention]')?.style.color==='rgb(17, 17, 17)');
 const name=row.locator('.overlay-message-header [data-username]');
 const original=await name.evaluate(el=>getComputedStyle(el).color);
 assert.equal(original,'rgb(0, 0, 255)');
 await row.evaluate(el=>window.contrastProbe={row:el,name:el.querySelector('.overlay-message-header [data-username]'),body:el.querySelector('.overlay-message-content'),mention:el.querySelector('[data-mention]')});
 await page.locator('#search-options').fill('Readable identity colors');
 await page.locator('#opt-identityContrast').check();
 await page.waitForFunction(()=>document.querySelector('#chat-preview').contentDocument.querySelector('[data-message-id=writer]')?.dataset.identityContrast==='true');
 const opaque=await row.evaluate(el=>{
  const n=el.querySelector('.overlay-message-header [data-username]'),m=el.querySelector('[data-mention]'),c=el.querySelector('.overlay-message-content'),link=el.querySelector('[data-overlay-link]'),time=el.querySelector('time');
  const lum=value=>value.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
  const bg=getComputedStyle(el).backgroundColor;
  const ratio=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  return {nameContrast:ratio(lum(getComputedStyle(n).color),lum(bg)),mentionContrast:ratio(lum(getComputedStyle(m).color),lum(bg)),
   background:bg,nameDirection:getComputedStyle(n).direction,contentDirection:getComputedStyle(c).direction,linkDirection:getComputedStyle(link).direction,
   isolated:[n,m,c,link,time].every(x=>getComputedStyle(x).unicodeBidi==='isolate'),
   headerDirection:getComputedStyle(el.querySelector('.overlay-message-header')).direction,
   sameNodes:window.contrastProbe.row===el&&window.contrastProbe.name===n&&window.contrastProbe.body===c&&window.contrastProbe.mention===m};
 });
 assert.ok(opaque.nameContrast>=4.5&&opaque.mentionContrast>=4.5,JSON.stringify(opaque));
 assert.equal(opaque.nameDirection,'rtl');assert.equal(opaque.contentDirection,'rtl');assert.equal(opaque.linkDirection,'ltr');assert.equal(opaque.headerDirection,'ltr');assert.ok(opaque.isolated&&opaque.sameNodes);
 const painted=frame.locator('[data-message-id=paint] .overlay-message-header [data-username]');
 assert.equal(await painted.evaluate(el=>getComputedStyle(el).color),'rgb(18, 52, 86)');
 assert.equal(await painted.getAttribute('data-identity-outline'),null);
 await page.locator('#search-options').fill('Style pack');
 await page.locator('#opt-chatStyle').selectOption('phosphor');
 await name.locator('xpath=self::*[@data-identity-outline="light"]').waitFor();
 assert.ok((await name.evaluate(el=>getComputedStyle(el).textShadow)).includes('rgb(255, 255, 255)'));
 await page.locator('#opt-chatStyle').selectOption('plain');
 await page.waitForFunction(()=>document.querySelector('#chat-preview').contentDocument.querySelector('[data-message-id=writer]')?.dataset.identityBackground==='#10121b');
 await page.locator('#search-options').fill('background opacity');
 await page.locator('#opt-backgroundAlpha').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await name.locator('xpath=self::*[@data-identity-outline="light"]').waitFor();
 assert.equal(await name.evaluate(el=>getComputedStyle(el).color),original);
 assert.ok((await name.evaluate(el=>getComputedStyle(el).textShadow)).includes('rgb(255, 255, 255)'));
 assert.equal(await row.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(16, 18, 27, 0)');
 await page.locator('#search-options').fill('Readable identity colors');await page.locator('#opt-identityContrast').uncheck();
 await page.waitForFunction(()=>!document.querySelector('#chat-preview').contentDocument.querySelector('[data-message-id=writer] [data-identity-outline]'));
 assert.equal(await name.evaluate(el=>getComputedStyle(el).color),original);
 assert.deepEqual(errors,[]);
 console.log({...opaque,transparentOutline:true,paintPreserved:true,disabledRestored:true});
}finally{await browser?.close();await server.close();}
