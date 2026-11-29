// Real built browser source and portable file, synthetic anonymous IRC socket.
// No user credentials, actual provider messages or real OBS profile.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
const root=resolve(import.meta.dirname,'../..'),dist=resolve(root,'dist-pages');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const dir=await mkdtemp(resolve(tmpdir(),'overlay-recursion-file-'));
const template=await readFile(resolve(dist,'portable-overlay.html'),'utf8');
const query='source=twitch:garden&sharedChat=0&wallField=recursion&distance=120&wallSize=48&wallTtl=60&wallTrailHalfLife=0.2&wallTrailResolution=100';
const file=resolve(dir,'wall.html');
await writeFile(file,template.replace('data-view="__OVERLAY_VIEW__" data-portable-query="__OVERLAY_QUERY__"','data-view="wall" data-portable-query="'+query.replaceAll('&','&amp;')+'"'));
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 try{
  const target=resolve(dist,path.replace(/^\/overlay-kit\//,''));
  if(!target.startsWith(dist+'/')){res.writeHead(404);res.end();return;}
  const data=await readFile(target);
  const type=path.endsWith('.html')?'text/html':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':path.endsWith('.svg')?'image/svg+xml':path.endsWith('.json')?'application/json':'application/octet-stream';
  res.setHeader('Content-Type',type);res.end(data);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const origin='http://127.0.0.1:'+server.address().port;
 const art=await readFile(resolve(root,'public/assets/smile.svg'));
 for(const [name,url] of [['pages',origin+'/overlay-kit/wall.html?'+query],['portable',pathToFileURL(file).href]]){
  const context=await browser.newContext({viewport:{width:640,height:360}}),errors=[],requests=[];
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>requests.push(r.url()));
  // Emulate a CDN allowing an ordinary image load, but not CORS pixel access.
  await context.route('https://static-cdn.jtvnw.net/emoticons/**',route=>route.fulfill({contentType:'image/svg+xml',body:art}));
  await context.route(/^https:\/\//,route=>route.request().url().startsWith('https://static-cdn.jtvnw.net/emoticons/')?route.fallback():route.fulfill({status:200,contentType:'application/json',body:'{}'}));
  let socket,joined=0;
  await context.routeWebSocket(/wss:\/\/irc-ws\.chat\.twitch\.tv/,ws=>{
   socket=ws;
   ws.onMessage(m=>{
    if(String(m).includes('JOIN #garden')){
     joined++;
     ws.send('@emote-only=0 :tmi.twitch.tv ROOMSTATE #garden\r\n');
     for(let i=0;i<3;i++)ws.send('@id=fixture-'+i+';display-name=Viewer'+i+';user-id='+i+';color=#FF0000;emotes=25:0-4;tmi-sent-ts='+Date.now()+' :viewer'+i+'!viewer@viewer.tmi.twitch.tv PRIVMSG #garden :Kappa\r\n');
    }
   });
  });
  await page.goto(url);
  await page.locator('.overlay-wall-item').nth(2).waitFor({timeout:15000});
  await page.waitForFunction(()=>[...document.querySelectorAll('.overlay-wall-item img')].length===3&&[...document.querySelectorAll('.overlay-wall-item img')].every(e=>e.complete&&e.naturalWidth>0));
  const canvas=page.locator('.overlay-wall-recursion');await canvas.waitFor();
  await page.waitForFunction(()=>{const c=document.querySelector('.overlay-wall-recursion');try{c.getContext('2d').getImageData(0,0,1,1);return false;}catch(e){return e.name==='SecurityError';}});
  const old=await page.locator('.overlay-wall-item').first().evaluate(e=>e.style.translate);
  await page.waitForFunction(v=>document.querySelector('.overlay-wall-item').style.translate!==v,old);
  assert.equal(joined,1);
  socket.send('@target-msg-id=fixture-0 :tmi.twitch.tv CLEARMSG #garden :Kappa\r\n');
  await page.waitForFunction(()=>document.querySelectorAll('.overlay-wall-item').length===2);
  assert.deepEqual(errors,[]);
  if(name==='portable')assert.deepEqual(requests.filter(u=>u.startsWith('file:')||u.startsWith(origin)),[url]);
  console.log('PASS',name,'built direct socket, three actual emote heads, cross-origin art stamped into recursive history, moderation removes target');
  await context.close();
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
