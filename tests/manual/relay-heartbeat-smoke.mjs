// Real Chromium WebSocket transport against a deliberately silent local fixture.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:http';
import {build} from 'esbuild';
import {WebSocketServer} from 'ws';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const bundle=await build({stdin:{contents:"import {connectLiveSource} from './src/live-client'; window.startFixture=()=>{window.states=[];window.received=[];window.fixture=connectLiveSource(event=>window.received.push(event),status=>window.states.push(status.state));};",resolveDir:root},bundle:true,platform:'browser',write:false});
const server=createServer((req,res)=>{
 if(req.url==='/fixture.js'){res.writeHead(200,{'content-type':'application/javascript'});res.end(bundle.outputFiles[0].text);}
 else{res.writeHead(200,{'content-type':'text/html'});res.end('<!doctype html><script src="/fixture.js"></script>');}
});
const wss=new WebSocketServer({server,path:'/live'});
let browser,connections=0;
const until=async(predicate)=>{
 for(let i=0;i<100;i++){if(await predicate())return;await new Promise(resolve=>setTimeout(resolve,30));}
 throw Error('Timed out waiting for fixture state');
};
try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 wss.on('connection',ws=>{
  connections++;
  ws.send(JSON.stringify({type:'heartbeat',version:1}));
  ws.send(JSON.stringify({type:'status',status:{channel:'garden',platform:'twitch',state:'connected',emotes:'ready',badges:'ready',error:null}}));
  // First connection intentionally stops sending heartbeats without closing.
  if(connections===2)ws.send(JSON.stringify({type:'event',event:{type:'clear'}}));
 });
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage();
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.clock.install();
 await page.evaluate(()=>window.startFixture());
 await until(()=>page.evaluate(()=>window.states.includes('connected')));
 assert.equal(connections,1);
 await page.clock.fastForward(60000);
 await page.clock.runFor(500);
 await until(()=>page.evaluate(()=>window.received.length===1));
 assert.equal(connections,2);
 assert.deepEqual(await page.evaluate(()=>window.states),['connected','reconnecting','connected']);
 await page.evaluate(()=>window.fixture.dispose());
 await page.clock.fastForward(120000);
 assert.equal(connections,2);
 assert.deepEqual(errors,[]);
 console.log({connections,recovery:true,eventDeliveryAfterReconnect:true,disposed:true});
}finally{
 await browser?.close();
 for(const ws of wss.clients)ws.terminate();
 await new Promise(resolve=>wss.close(resolve));
 await new Promise(resolve=>server.close(resolve));
}
