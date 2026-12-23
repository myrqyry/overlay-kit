// Real local host and production source/editor; controlled local art, no live accounts.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createTwitchBadgeCatalog} from '../../src/shared/twitch-badges';
import {createLiveServer} from '../../server/http';
import {parseMessageFragments,type ChatEvent} from '@myrqyry/chatbus';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const dir=mkdtempSync(join(tmpdir(),'atlas-source-smoke-')),cache=join(dir,'cache'),input=join(dir,'source.png');
let url='https://static-cdn.jtvnw.net/emoticons/v2/25/default/dark/3.0';
let host:Awaited<ReturnType<typeof createLiveServer>>|undefined,browser:any,emit:((e:ChatEvent)=>void)|undefined;
try{
 mkdirSync(cache);
 execFileSync('python3',['-B','-c',`from PIL import Image
import sys
frames=[]
for c in ["red","green","blue","yellow","magenta"]:
 im=Image.new("RGBA",(12,8));im.paste(c,(2,2,10,6));frames.append(im)
frames[0].save(sys.argv[1],save_all=True,append_images=frames[1:],duration=[400,700,1100,300,900],loop=0)`,input]);
 for(const flags of [[],['--half-frames']])execFileSync('python3',['-B',join(root,'scripts/emote-atlas.py'),input,cache,'--cache-source-url',url,...flags]);
 host=await createLiveServer({port:0,restore:false,root:join(root,'dist-demo'),emoteAtlasCache:cache,
  source:{connect(input){emit=input.onEvent;input.onStateChange?.('connected');return{close(){}};},emotes:async()=>({emotes:{},complete:true})},
  badgeCatalog:()=>createTwitchBadgeCatalog(async()=>[]),cosmetics:()=>({resolve:async()=>null})});
 const origin=host.address;
 const response=await fetch(origin+'/api/live/connect',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({platform:'twitch',channel:'example'})});
 assert.equal(response.status,200,await response.text());assert(emit);
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 let browserDecode=false,decodeRequests=0;
 const bytes=readFileSync(input);
 await context.route('**/*',(r:any)=>{
  if(r.request().url().startsWith(origin+'/'))return r.continue();
  if(browserDecode&&r.request().url()===url){
   if(r.request().resourceType()==='fetch')decodeRequests++;
   return r.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'image/png'},body:bytes});
  }
  return r.abort();
 });
 const errors:string[]=[];
 let sequence=0;
 const publish=()=>{
  const message={platform:'twitch' as const,channelName:'example',channelId:'42',id:'proof-'+(++sequence),timestamp:Date.now(),
   user:{platform:'twitch' as const,id:'123',username:'alice'},text:'Kappa',fragments:parseMessageFragments('Kappa',{emotes:{Kappa:{id:browserDecode?'26':'25',code:'Kappa',provider:'twitch',url,zeroWidth:false,animated:true}}})};
  emit!({...message,type:'message',origin:'live',message});
  return message.id;
 };
 for(const mode of ['original','atlas','half','static','recursion']){
  const page=await context.newPage();page.on('pageerror',(e:Error)=>errors.push(e.message));
  let catalogRequests=0;page.on('request',(r:any)=>{if(r.url()===origin+'/api/emote-atlases')catalogRequests++;});
  await page.goto(origin+'/wall.html?channel=example&motion=still&wallTtl=60&wallAnimationQuality='+(mode==='recursion'?'atlas&wallField=recursion':mode));
  const prepared=mode!=='original'&&mode!=='recursion';
  if(prepared)await page.locator('#overlay-root[data-wall-atlas-state=ready]').waitFor();
  await page.waitForTimeout(750);
  let id=publish();
  const item=page.locator('[data-wall-item*='+JSON.stringify(id+':emote:')+']').filter({has:page.locator('.overlay-emote[data-code=Kappa]')});
  await item.first().waitFor({timeout:5000});
  if(prepared){
   const sprite=item.first().locator('[data-emote-atlas]');
   assert.equal(await sprite.count(),1);
   const bg=await sprite.evaluate((el:HTMLElement)=>el.style.backgroundSize);
   const original=await (await fetch(origin+'/api/emote-atlases')).json() as {assets:{manifest:{halfFrames:boolean;width:number;height:number;frameHeight:number}}[]};
   const candidates=original.assets.filter(a=>mode==='half'?a.manifest.halfFrames:mode==='atlas'?!a.manifest.halfFrames:true);
   assert(candidates.some(a=>{const scale=48/a.manifest.frameHeight;return bg===a.manifest.width*scale+'px '+a.manifest.height*scale+'px';}));
   if(mode==='static'){await page.waitForTimeout(1200);assert.equal(await sprite.getAttribute('data-atlas-frame'),'0');}
   else await page.waitForFunction(()=>Array.from(document.querySelectorAll('[data-emote-atlas]')).some(el=>el.getAttribute('data-atlas-frame')!=='0'),{},{timeout:4500});
   assert.equal(catalogRequests,1);
  }else{assert.equal(await item.first().locator('img').count(),1);assert.equal(catalogRequests,0);}
  await page.close();
  console.log('PASS production wall mode '+mode+' (fixture '+id+')');
 }
 browserDecode=true;url="https://static-cdn.jtvnw.net/emoticons/v2/26/default/dark/3.0";
 const browserPage=await context.newPage();browserPage.on('pageerror',(e:Error)=>errors.push(e.message));
 let localRequests=0;browserPage.on('request',(r:any)=>{if(r.url().includes('/api/emote-atlases'))localRequests++;});
 await browserPage.goto(origin+'/wall.html?channel=example&motion=still&wallTtl=60&wallAnimationQuality=auto-half');
 await browserPage.locator('#overlay-root[data-wall-atlas-state=browser]').waitFor();
 await browserPage.waitForTimeout(750);
 const first=publish();
 await browserPage.locator('[data-wall-item*='+JSON.stringify(first+':emote:')+'] img').first().waitFor({state:'attached',timeout:5000});
 await browserPage.locator('#overlay-root[data-wall-atlas-prepared="1"]').waitFor({timeout:10000});
 const second=publish(),third=publish();
 for(const id of [second,third]){
  const sprite=browserPage.locator('[data-wall-item*='+JSON.stringify(id+':emote:')+'] [data-emote-atlas]');
  await sprite.waitFor();assert.match(await sprite.evaluate((e:HTMLElement)=>e.style.backgroundImage),/blob:/);
 }
 assert.equal(localRequests,0);assert.equal(decodeRequests,1);
 await browserPage.waitForFunction(()=>Array.from(document.querySelectorAll('[data-emote-atlas]')).some(el=>el.getAttribute('data-atlas-frame')==='1'),{},{timeout:5000});
 const colors=await browserPage.locator('[data-emote-atlas]').first().evaluate(async(el:HTMLElement)=>{
  const match=/url\(["']?(blob:[^"')]+)["']?\)/.exec(el.style.backgroundImage);if(!match)throw Error('Missing atlas');
  const bitmap=await createImageBitmap(await (await fetch(match[1]!)).blob());
  const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
  const c=canvas.getContext('2d')!;c.drawImage(bitmap,0,0);bitmap.close();
  return [[4,4],[18,4],[4,14]].map(([x,y])=>Array.from(c.getImageData(x!,y!,1,1).data));
 });
 assert.deepEqual(colors,[[255,0,0,255],[0,0,255,255],[255,0,255,255]]);
 await browserPage.close();browserDecode=false;
 console.log('PASS automatic browser APNG half frames: real retained pixels, one decode, reused for later messages, zero host-cache calls');
 const studio=await context.newPage();studio.on('pageerror',(e:Error)=>errors.push(e.message));
 await studio.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:true,chat:false,avatars:false,events:false})));
 await studio.goto(origin+'/');await studio.locator('#edit-wall').click();
 await studio.locator('#search-options').fill('Animation playback');
 const select=studio.locator('#opt-wallAnimationQuality');
 await select.selectOption('half');await select.dispatchEvent('change');
 await studio.waitForFunction(()=>new URL((document.querySelector('#wall-url') as HTMLAnchorElement).href).searchParams.get('wallAnimationQuality')==='half');
 await studio.frameLocator('#wall-preview').locator('#overlay-root[data-wall-atlas-state=ready]').waitFor();
 await select.selectOption('original');await select.dispatchEvent('change');
 await studio.frameLocator('#wall-preview').locator('#overlay-root[data-wall-atlas-state=original]').waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS Studio setting, exported OBS source URL, preview mode switch');
}finally{await browser?.close();await host?.close();rmSync(dir,{recursive:true,force:true});}
