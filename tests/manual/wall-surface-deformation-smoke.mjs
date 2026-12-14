// Compare actual Chromium pixels in a fixed, layered artwork fixture and
// verify the real Studio-to-wall route, not merely filter declarations.
import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-wall-surface',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
const temp=mkdtempSync(join(tmpdir(),'overlay-surface-'));
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const origin=server.resolvedUrls.local[0];
 await page.route('**/*',r=>r.request().url().startsWith(origin)||r.request().url().startsWith('data:')?r.continue():r.abort());
 await page.goto(origin+'wall.html?live=0');
 await page.evaluate(async()=>{
  const {createWallSurfaceDeformation}=await import('/src/wall-surface-deformation.ts');
  await import('/src/wall-motion.css');
  const host=document.createElement('div');host.id='warp-fixture';host.style.cssText='position:fixed;left:20px;top:20px;width:240px;height:240px;background:#000;z-index:99999';
  const item=document.createElement('div');item.className='overlay-wall-item';item.style.cssText='position:absolute;left:60px;top:60px;width:120px;height:120px';
  const img=document.createElement('img');img.width=120;img.height=120;img.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect x="12" y="12" width="96" height="96" rx="12" fill="coral"/><path d="M18 30H102M18 50H102M18 70H102M18 90H102M40 18V102M80 18V102" stroke="white" stroke-width="3"/><circle cx="60" cy="60" r="12" fill="lime"/></svg>');
  item.append(img);host.append(item);document.body.append(host);await img.decode();
  const warp=createWallSurfaceDeformation(host);
  window.warpFixture={warp,item,host};
 });
 const fixture=page.locator('#warp-fixture');
 const before=join(temp,'before.png');await fixture.screenshot({path:before});
 const results={};
 for(const material of ['gelatin','clay','paper']){
  await page.evaluate(m=>{const {warp,item}=window.warpFixture;warp.configure(m,100);warp.apply(item,4);},material);
  const after=join(temp,material+'.png');await fixture.screenshot({path:after});
  results[material]=Number(execFileSync('python3',['-c','from PIL import Image, ImageChops; import sys; a,b=[Image.open(p).convert("RGB") for p in sys.argv[1:]]; print(sum(p!=(0,0,0) for p in ImageChops.difference(a,b).getdata()))',before,after],{encoding:'utf8'}).trim());
  assert.ok(results[material]>100,material+' did not modify visible pixels');
 }
 await page.evaluate(()=>{const {warp,host}=window.warpFixture;warp.dispose();host.remove();});
 console.log('Changed actual pixels versus original:',results);
 await page.goto(origin+'?motion=float');await page.locator('#edit-wall').click();
 await page.locator('#wall-preview[data-preview-ready=true]').waitFor();
 await page.locator('#search-options').fill('motion');
 const recipe=page.locator('#wall-motion-recipe');
 await recipe.selectOption('paper-ball');await recipe.locator('..').getByRole('button',{name:'Apply motion recipe'}).click();
 await page.locator('#search-options').fill('');
 const slider=page.locator('#opt-wallSurfaceWarp');
 assert.equal(await slider.inputValue(),'90');
 assert.equal(new URL(await page.locator('#wall-url').getAttribute('href'),page.url()).searchParams.get('wallSurfaceWarp'),'90');
 const frame=page.frameLocator('#wall-preview');
 const item=frame.locator('[data-wall-item][data-wall-surface-level]').first();
 await item.waitFor({timeout:8000});
 assert.match(await item.evaluate(e=>getComputedStyle(e).filter),/url\(/);
 assert.equal(await frame.locator('[data-wall-surface-resource] filter').count(),4);
 await slider.evaluate(e=>{e.value='0';e.dispatchEvent(new Event('change',{bubbles:true}));});
 await frame.locator('[data-wall-surface-resource]').waitFor({state:'detached'});
 assert.equal(await frame.locator('[data-wall-surface-level]').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS real pixel displacement for all materials, Studio recipe, URL, active physics warp and cleanup');
}finally{await browser?.close();await server.close();rmSync(temp,{recursive:true,force:true});}
