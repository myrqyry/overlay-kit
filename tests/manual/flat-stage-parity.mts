import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createLiveServer} from '../../server/http';
import {parseTwitchIrcLine,normalizeTwitchIrcFrame,type ChatEvent} from '@myrqyry/chatbus';
import {createStageSnapshot,stageSnapshotURL} from '../../src/stage-source';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const dir=mkdtempSync(join(tmpdir(),'overlay-flat-smoke-'));
let emit:((event:ChatEvent)=>void)|undefined;
const host=await createLiveServer({port:0,root:resolve(root,'dist-demo'),restore:false,configPath:join(dir,'channels.json'),profilePath:join(dir,'profiles.json'),oauthFile:join(dir,'oauth.json'),source:{connect(input){emit=input.onEvent;input.onStateChange?.('connected');return {close(){}};},emotes:async()=>({complete:true,emotes:{}})},cosmetics:()=>({resolve:async()=>null})});
let browser:any;
try{
 const base=host.address+'/',post=(path:string,value:unknown)=>fetch(base+path,{method:'POST',headers:{Origin:host.address,'Content-Type':'application/json'},body:JSON.stringify(value)});
 assert.equal((await post('api/live/connect',{platform:'twitch',channel:'garden'})).status,200);
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors:string[]=[];
 page.on('pageerror',(e:Error)=>errors.push(e.message));
 const {execFileSync}=await import('node:child_process');
 const {writeFileSync}=await import('node:fs');
 const compare=(a:Buffer,b:Buffer)=>JSON.parse(execFileSync('python3',['-c',`from PIL import Image
import sys,io,json,struct
data=sys.stdin.buffer.read()
n=struct.unpack('>I',data[:4])[0]
a=Image.open(io.BytesIO(data[4:4+n])).convert('RGBA')
b=Image.open(io.BytesIO(data[4+n:])).convert('RGBA')
pairs=list(zip(a.getdata(),b.getdata()))
visible=sum(x[3]>0 or y[3]>0 for x,y in pairs)
different=sum(x!=y for x,y in pairs)
outside=sum((x[3]>0)!=(y[3]>0) for x,y in pairs)
print(json.dumps(dict(visible=visible,pixels=len(pairs),different=different,alphaMaskDiff=outside,maxDelta=max((max(abs(i-j) for i,j in zip(x,y)) for x,y in pairs),default=0))))`],{input:Buffer.concat([Buffer.from([(a.length>>>24)&255,(a.length>>>16)&255,(a.length>>>8)&255,a.length&255]),a,b]),encoding:'utf8'}));
 const other=await browser.newPage({viewport:{width:1280,height:720}});
 other.on('pageerror',(e:Error)=>errors.push(e.message));
 const cases=[
  {name:'stack-floating',view:'chat',query:'font=22&nameplate=floating&background=100&enter=none&letterEnter=none&exit=none&ttl=120&chatPalette=Synthwave84&messageOutline=2',w:640,h:360},
  {name:'strip-narrow-safe',view:'chat',query:'font=18&layout=strip&nameplate=floating&chatBroadcastSafe=title&chatBottomClearance=10&enter=none&letterEnter=none&exit=none&ttl=120&chatPalette=original',w:320,h:160},
  {name:'crisp-portrait',view:'chat',query:'font=24&chatCrispKey=1&background=100&enter=none&letterEnter=none&exit=none&ttl=120',w:320,h:540},
  {name:'event-material',view:'events',query:'eventStyle=soft&eventMotion=none&eventDuration=30&eventFont=30&eventPalette=Synthwave84',w:480,h:360}
 ] as const;
 const results=[];
 for(const c of cases){
  // Distinct pages; close previous subscriptions and clear cached replay.
  await page.goto('about:blank');await other.goto('about:blank');
  emit!({type:'system',platform:'twitch',timestamp:Date.now(),channelName:'garden',data:{kind:'chat-clear'} });
  const viewport={width:1280,height:720},region={x:0,y:0,width:c.w/1280*100,height:c.h/720*100};
  const url=stageSnapshotURL(base,createStageSnapshot(base,[{view:c.view,url:c.view+'.html?'+c.query,region}]));
  await page.goto(url);await other.goto(url.replace('/stage.html','/flat-stage.html'));
  const a=page.frameLocator('iframe[data-view='+c.view+']').locator('#overlay-root'),b=other.locator('.stage-layer-root[data-layer-view='+c.view+']');
  await a.waitFor();await b.waitFor();
  await page.waitForFunction(()=>document.querySelector('iframe')?.contentDocument?.querySelector('[data-stage-relay=shared]'));
  await other.locator('[data-stage-relay=shared]').waitFor();
  await page.waitForTimeout(250);
  if(c.view==='chat'){
   const id='parity-'+c.name;
   emit!(normalizeTwitchIrcFrame(parseTwitchIrcLine('@id='+id+';display-name=Viewer;color=#ff55aa;user-id=1 :viewer!viewer@viewer.tmi.twitch.tv PRIVMSG #garden :A crisp test message')!,{channel:'garden',fallbackId:'unused'})!);
  }else emit!({type:'raid',platform:'twitch',timestamp:Date.now(),channelName:'garden',user:{platform:'twitch',id:'raider',username:'raider'},data:{count:23}});
  const sel=c.view==='chat'?'.overlay-chat-message':'.overlay-event-alert';
  await a.locator(sel).last().waitFor();await b.locator(sel).last().waitFor();
  await page.waitForTimeout(350);
  const metric=async(loc:any)=>loc.evaluate((el:HTMLElement)=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {x:r.x,y:r.y,width:r.width,height:r.height,font:s.fontFamily,size:s.fontSize,display:s.display};});
  const m1=await metric(a.locator(sel).last()),m2=await metric(b.locator(sel).last());
  const clip={x:0,y:0,width:c.w,height:c.h};
  const p1=await page.screenshot({clip,omitBackground:true,animations:'disabled'}),p2=await other.screenshot({clip,omitBackground:true,animations:'disabled'});
  const result={name:c.name,iframe:m1,flat:m2,...compare(p1,p2)};results.push(result);console.log(JSON.stringify(result));
  if(process.env.PARITY_IMAGES){writeFileSync(join(process.env.PARITY_IMAGES,c.name+'-iframe.png'),p1);writeFileSync(join(process.env.PARITY_IMAGES,c.name+'-flat.png'),p2);}
 }
 assert.deepEqual(errors,[]);
 if(process.env.PARITY_OUTPUT)writeFileSync(process.env.PARITY_OUTPUT,JSON.stringify(results,null,2)+'\n');
 assert.ok(results.every(r=>r.visible>0&&r.visible<r.pixels&&r.different===0),'Visual parity differences');
}finally{await browser?.close();await host.close();rmSync(dir,{recursive:true,force:true});}
