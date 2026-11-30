// Real built studio and browser-source pages. Synthetic identities only.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {preview} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const server=await preview({root,preview:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
const colors={twitch:'rgb(145, 70, 255)',kick:'rgb(83, 252, 24)',youtube:'rgb(255, 0, 51)'};
const badge=(provider,id)=>({provider,id,name:id,url:'/assets/smile.svg'});
const fixture=(platform,id=platform)=>({id,sourceId:'preview:simulator',platform,timestamp:Date.now(),user:{name:'Viewer',color:'#a8d5c0',badges:[badge('ffz','cosmetic'),badge(platform,'subscriber'),badge(platform,'moderator')]},parts:[{type:'text',text:'Hello again'}]});
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:320,height:240}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const origin=new URL(server.resolvedUrls.local[0]).origin;
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 for(const [layout,nameplate] of [['stack','inline'],['stack','floating'],['strip','inline'],['strip','floating'],['spotlight','floating']]){
  await page.goto(origin+'/chat.html?preview=1&live=0&enter=none&ttl=60&badgeOrder=grouped&platformStripe=1&platformBadges=0&messageBg=user-color&messageOutline=2&backgroundAlpha=0&layout='+layout+'&nameplate='+nameplate);
  for(const platform of ['twitch','kick','youtube','tiktok']){
   await page.evaluate(message=>window.postMessage({type:'overlay-kit-simulated-chat',message},location.origin),fixture(platform));
   const row=page.locator('[data-message-id='+platform+']');
   await row.waitFor();
   const result=await row.evaluate(el=>{
    const s=el.querySelector('.overlay-platform-stripe'),b=s.getBoundingClientRect(),r=el.getBoundingClientRect();
    const c=el.querySelector('.overlay-message-content').getBoundingClientRect(),style=getComputedStyle(s);
    return {color:style.backgroundColor,gradient:style.backgroundImage,width:b.width,height:b.height,inside:b.left>=r.left&&b.right<=r.right&&b.top>=r.top&&b.bottom<=r.bottom,clear:b.right<=c.left,pointer:style.pointerEvents,labels:[...el.querySelectorAll('[data-badge-container] img')].map(e=>e.alt),outline:el.querySelectorAll('[data-message-paint-outline]').length};
   });
   assert.ok(result.inside&&result.clear&&result.width===3&&result.height>0,JSON.stringify({layout,nameplate,platform,result}));
   assert.equal(result.pointer,'none');
   if(platform==='tiktok')assert.match(result.gradient,/linear-gradient/);else assert.equal(result.color,colors[platform]);
   assert.deepEqual(result.labels,['moderator','subscriber','cosmetic']);
  }
  console.log('PASS source layout',layout,nameplate,'all 4 platform colors, contained stripe, content clearance');
 }
 await page.setViewportSize({width:1280,height:720});
 await page.goto(origin+'/');
 await page.locator('#edit-chat').click();
 await page.locator('#chat-preview[data-preview-ready=true]').waitFor();
 const frame=page.frameLocator('#chat-preview');
 await page.evaluate(message=>document.querySelector('#chat-preview').contentWindow.postMessage({type:'overlay-kit-simulated-chat',message},location.origin),fixture('kick','editor-platform-test'));
 const row=frame.locator('[data-message-id=editor-platform-test]');await row.waitFor();
 await row.evaluate(el=>{window.platformProbe={el,body:el.querySelector('.overlay-message-content'),name:el.querySelector('[data-username]')};});
 await page.locator('#search-options').fill('Badge order');
 await page.locator('#opt-badgeOrder').selectOption('grouped');
 await row.locator('[data-badge-container] img').first().waitFor();
 await row.evaluate(async el=>{for(let i=0;i<40;i++){if(el.querySelector('[data-badge-container] img')?.alt==='moderator')return;await new Promise(r=>setTimeout(r,50));}throw Error('Badge order did not update');});
 await page.locator('#search-options').fill('Platform color stripe');
 await page.locator('#opt-platformStripe').check();
 await row.locator('.overlay-platform-stripe').waitFor();
 const q=new URL(await page.locator('#chat-url').evaluate(e=>e.href)).searchParams;
 assert.equal(q.get('badgeOrder'),'grouped');assert.equal(q.get('platformStripe'),'1');
 assert.ok(await row.evaluate(el=>window.platformProbe.el===el&&window.platformProbe.body===el.querySelector('.overlay-message-content')&&window.platformProbe.name===el.querySelector('[data-username]')));
 await page.locator('#opt-platformStripe').uncheck();
 await row.locator('.overlay-platform-stripe').waitFor({state:'detached'});
 assert.deepEqual(errors,[]);
 console.log('PASS studio manifest, live badge order/stripe patch, URL settings and unchanged content/name DOM');
}finally{await browser?.close();await new Promise(r=>server.httpServer.close(r));}
