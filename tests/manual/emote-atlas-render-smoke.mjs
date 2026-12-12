import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';

const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const dir=mkdtempSync(join(tmpdir(),'wall-atlas-smoke-'));
let server,browser;
try{
 const source=join(dir,'input.png'),output=join(dir,'prepared');
 execFileSync('python3',['-B','-c',`from PIL import Image
import sys
frames=[]
for c in ["red","green","blue","yellow","magenta"]:
 im=Image.new("RGBA",(12,8))
 im.paste(c,(2,2,10,6))
 frames.append(im)
frames[0].save(sys.argv[1],save_all=True,append_images=frames[1:],duration=[400,700,1100,300,900],loop=0)`,source]);
 execFileSync('python3',['-B',join(root,'scripts/emote-atlas.py'),source,output,'--half-frames']);
 const manifest=JSON.parse(readFileSync(join(output,'atlas.json'),'utf8'));
 assert.deepEqual(manifest.frames.map(f=>f.durationMs),[1100,1400,900]);
 const png=readFileSync(join(output,'atlas.png'));
 server=await createServer({root,cacheDir:'node_modules/.vite-emote-atlas-smoke',server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error',
  plugins:[{name:'atlas-fixture',configureServer(s){s.middlewares.use((req,res,next)=>{
   if(req.url==='/atlas-probe'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><body style="background:rgb(18,24,36);margin:0"></body></html>');}
   else if(req.url==='/atlas.png'){res.setHeader('Content-Type','image/png');res.end(png);}
   else next();
  });}}]});
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true});
 const page=await browser.newPage({viewport:{width:800,height:450},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]+'atlas-probe');
 await page.evaluate(async manifest=>{
  const {createEmoteAtlasRenderer}=await import('/src/emote-atlas-renderer.ts');
  const {createEmoteWall}=await import('/src/views.ts');
  const image=new Image();image.src='/atlas.png';await image.decode();
  let time=0,id=0;const queue=new Map();
  const clock={now:()=>time,request:fn=>{queue.set(++id,fn);return id;},cancel:id=>queue.delete(id)};
  const art={id:'fixture',code:'Fixture',url:'/original.gif',overlays:[],modifiers:[],animated:true};
  const renderer=createEmoteAtlasRenderer({document,assets:[{sourceUrl:art.url,manifest,image}],clock});
  const host=document.createElement('div');host.style.cssText='position:relative;width:800px;height:450px';document.body.append(host);
  const wall=createEmoteWall(host,{motion:'still',size:40,ttlMs:60000,renderArtwork:renderer.renderArtwork});
  const message=id=>({id,timestamp:1,user:{name:'Fixture',badges:[]},parts:[{type:'emote',emote:art}]});
  wall.receive(message('one'));wall.receive(message('two'));
  window.probe={wall,renderer,host,queue,tick(t){time=t;const callbacks=[...queue.values()];queue.clear();callbacks.forEach(fn=>fn(t));}};
 },manifest);
 const sprite=page.locator('[data-emote-atlas]').first();
 assert.equal(await page.locator('[data-emote-atlas]').count(),2);
 assert.equal(await page.evaluate(()=>window.probe.queue.size),1);
 const pixel=async expected=>{
  const screenshot=await sprite.screenshot({animations:'allow'});
  const result=JSON.parse(execFileSync('python3',['-B','-c',`from PIL import Image
import sys,io,json
im=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGB")
print(json.dumps([im.size,im.getpixel((im.width//2,im.height//2)),im.getpixel((1,1))]))`],{input:screenshot}).toString());
  const bounds=await sprite.boundingBox();assert.equal(bounds.width,60);assert.equal(bounds.height,40);
  assert(Math.abs(result[0][0]-60)<=1&&Math.abs(result[0][1]-40)<=1);assert.deepEqual(result[1],expected);assert.deepEqual(result[2],[18,24,36]);
 };
 await pixel([255,0,0]);
 await page.evaluate(()=>window.probe.tick(1100));await pixel([0,0,255]);
 await page.evaluate(()=>window.probe.tick(2500));await pixel([255,0,255]);
 await page.evaluate(()=>window.probe.tick(3400));await pixel([255,0,0]);
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.waitForFunction(()=>window.probe.queue.size===0);
 await pixel([255,0,0]);
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.waitForFunction(()=>window.probe.queue.size===1);
 await page.evaluate(()=>{const p=window.probe;p.wall.removeMessage('one');p.wall.removeMessage('two');});
 assert.equal(await page.locator('[data-emote-atlas]').count(),0);
 assert.equal(await page.evaluate(()=>window.probe.queue.size),0);
 await page.evaluate(()=>{window.probe.wall.dispose();window.probe.renderer.dispose();});
 assert.deepEqual(errors,[]);
 console.log('PASS actual wall + generated half-frame atlas: red/blue/magenta/red pixels, alpha, aspect ratio, one shared clock, reduced motion and moderation cleanup');
}finally{
 await browser?.close();await server?.close();rmSync(dir,{recursive:true,force:true});
}
