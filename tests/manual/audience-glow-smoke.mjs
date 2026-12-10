// Real browser renderer, native-compatible controlled loopback SSE fixture.
// No user profile, provider account, or external chat network.
import assert from 'node:assert/strict';
import {createServer as httpServer} from 'node:http';
import {createServer as viteServer} from 'vite';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const token='a'.repeat(64),clients=new Set();
const server=await viteServer({root,cacheDir:'node_modules/.vite-audience-glow',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
const sse=httpServer((req,res)=>{
 console.log("SSE_REQUEST",req.method,req.url.replace(/token=[a-f0-9]+/,"token=fixture"));
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname!=='/events'||u.searchParams.get('token')!==token||u.searchParams.get('channel')!=='twitch:room'){res.writeHead(403).end();return;}
 res.setHeader('Access-Control-Allow-Origin',req.headers.origin??'*');
 res.setHeader('Access-Control-Allow-Private-Network','true');
 if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Methods':'GET, OPTIONS'}).end();return;}
 res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});
 res.write(': connected\n\n');clients.add(res);req.on('close',()=>clients.delete(res));
});
const until=async(fn,label)=>{for(let i=0;i<250;i++){if(await fn())return;await new Promise(r=>setTimeout(r,40));}throw Error(label);};
const send=(event,value)=>{for(const res of clients)res.write((event?'event: '+event+'\n':'')+'data: '+JSON.stringify(value)+'\n\n');};
try{
 await server.listen();await new Promise(r=>sse.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:640,height:360}});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error('PAGEERROR',e.message);});
 page.on('requestfailed',r=>console.error('REQUEST_FAILED',r.url(),r.failure()?.errorText));
 page.on('console',m=>{if(m.type()==='error')console.error('BROWSER_ERROR',m.text());});
 const art=readFileSync(resolve(root,'public/assets/smile.svg'));
 await context.route(/^https:\/\//,r=>r.fulfill({status:200,contentType:'image/svg+xml',body:art}));
 const endpoint='http://127.0.0.1:'+sse.address().port+'/events?token='+token;
 const url=server.resolvedUrls.local[0]+'wall.html?source=twitch%3Aroom&audienceGlow=1&wallStyle=cut-paper&wallTtl=60&motion=still#chatterino='+encodeURIComponent(endpoint);
 await page.goto(url);
 await until(()=>clients.size===1,'native scoped SSE missing');
 const now=Date.now();
 send('',{type:'message',platform:'twitch',channelName:'room',origin:'live',timestamp:now,id:'m1',message:{id:'m1',platform:'twitch',channelName:'room',timestamp:now,user:{platform:'twitch',username:'viewer',id:'42'},text:'Kappa',fragments:[{type:'emote',text:'Kappa',emote:{id:'25',code:'Kappa',url:'https://static-cdn.jtvnw.net/emoticons/v2/25/default/dark/3.0',provider:'twitch',zeroWidth:false},overlays:[],modifiers:[]}]}});
 const artwork=page.locator('.overlay-wall-visual > .overlay-emote').first();
 await artwork.waitFor();
 await artwork.evaluate(el=>{el.dataset.audienceFixture='retained';});
 const filter=()=>artwork.evaluate(el=>getComputedStyle(el).filter);
 const baseline=await filter();
 const sample=(scope='twitch:room',level=.8,timestamp=Date.now())=>({version:1,scope,session:'1',level,participants:4,timestamp});
 send('synapse-audience-v1',sample('kick:room'));await page.waitForTimeout(120);
 assert.equal(await filter(),baseline);
 send('synapse-audience-v1',sample('twitch:room',.8,Date.now()-1000));await page.waitForTimeout(120);
 assert.equal(await filter(),baseline);
 send('synapse-audience-v1',sample());
 await until(async()=>await filter()!==baseline,'live filter never changed');
 const active=await filter();
 assert.ok(active.includes('drop-shadow')&&active.length>baseline.length,'preserves original material');
 await until(async()=>await filter()===baseline,'stale filter did not expire');
 assert.equal(await artwork.getAttribute('data-audience-fixture'),'retained');
 send('synapse-audience-v1',sample());
 await until(async()=>await filter()!==baseline,'second live sample missing');
 for(const client of clients)client.end();
 await until(async()=>await filter()===baseline,'disconnect did not reset');
 await page.close();await until(()=>clients.size===0,'SSE not disposed');
 assert.deepEqual(errors,[]);
 console.log('PASS: real Chromium emote artwork; scoped/stale rejection, audience glow composition, expiry, reconnect cleanup, retained artwork.\nBASE '+baseline+'\nACTIVE '+active);
}finally{await browser?.close();for(const res of clients)res.end();await new Promise(r=>sse.close(r));await server.close();}
