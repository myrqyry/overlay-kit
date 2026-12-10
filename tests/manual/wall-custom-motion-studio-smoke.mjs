// Real Studio controls -> persisted source URL -> live preview settings.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-wall-custom-studio',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]+'?motion=float');
 await page.locator('#edit-wall').click();
 await page.locator('#wall-preview[data-preview-ready=true]').waitFor();
 await page.locator('#search-options').fill('motion');
 const select=page.locator('#opt-motion');
 await select.waitFor();
 assert.equal(await select.inputValue(),'float');
 const path=page.locator('#opt-wallMotionPath');
 assert.equal(await path.isVisible(),false);
 await select.selectOption('custom');
 await page.locator('#search-options').fill('');
 // Open the Movement group if collapsed.
 await select.evaluate(el=>{const details=el.closest('details');if(details)details.open=true;});
 await path.waitFor();
 assert.equal(await path.inputValue(),'corkscrew');
 assert.equal(await page.locator('#opt-wallDepthDirection').inputValue(),'toward');
 assert.equal(await page.locator('#opt-wallMotionMaterial').inputValue(),'rubber');
 assert.equal(await page.locator('#opt-wallImpact').inputValue(),'stick');
 assert.equal(await page.locator('#opt-wallSpeed').inputValue(),'1');
 const frame=page.frameLocator('#wall-preview');
 const preview=frame.locator('body');
 await preview.evaluate(()=>{window.customMotionUpdates=[];window.addEventListener('message',e=>{if(e.data?.type==='overlay-kit-preview-settings')window.customMotionUpdates.push(e.data.settings);});});
 await path.selectOption('straight');
 await page.locator('#opt-wallDepthDirection').selectOption('away');
 await page.locator('#opt-wallMotionMaterial').selectOption('rigid');
 await page.locator('#opt-wallImpact').selectOption('bounce');
 const query=new URL(await page.locator('#wall-url').getAttribute('href'),page.url()).searchParams;
 for(const [key,value] of Object.entries({motion:'custom',wallMotionPath:'straight',wallDepthDirection:'away',wallMotionMaterial:'rigid',wallImpact:'bounce'}))assert.equal(query.get(key),value);
 await preview.evaluate(()=>new Promise((resolve,reject)=>{
  const start=performance.now();const check=()=>{const s=window.customMotionUpdates.at(-1);if(s?.wallMotionPath==='straight'&&s.wallDepthDirection==='away'&&s.wallMotionMaterial==='rigid'&&s.wallImpact==='bounce')resolve();else if(performance.now()-start>3000)reject(Error('preview modifier configuration missing'));else requestAnimationFrame(check);};check();
 }));
 await select.selectOption('float');
 assert.equal(await path.isVisible(),false);
 assert.deepEqual(errors,[]);
 console.log('Studio custom defaults, four independent controls, source URL, preview delivery and conditional visibility passed');
}finally{await browser?.close();await server.close();}
