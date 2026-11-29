import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
import {readFileSync} from 'node:fs';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-editor-density',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1600,height:815},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]);
 await page.locator('#edit-chat').click();
 await page.locator('#opt-enter').waitFor({state:'attached'});
 await page.locator('.option-section:has(#opt-enter) > summary').evaluate(el=>el.parentElement.open=true);
 const read=()=>page.evaluate(()=>{
  const rect=s=>{const e=document.querySelector(s),r=e.getBoundingClientRect(),c=getComputedStyle(e);return {x:r.x,y:r.y,w:r.width,h:r.height,font:c.fontSize};};
  return {header:rect('.app-chrome'),brand:rect('.workbench-brand'),title:rect('.brand-name'),glyph:rect('.brand-glyph'),tabs:rect('.workspace-tab'),tabIcon:rect('.workspace-tab .mingcute-icon'),sidebar:rect('#overlay-inspector'),connection:rect('.live-session'),search:rect('#search-options'),searchIcon:rect('.inspector-search .mingcute-icon'),section:rect('.option-section:has(#opt-enter) > summary'),sectionTitle:rect('.option-section:has(#opt-enter) .option-section-title'),sectionIcon:rect('.option-section:has(#opt-enter) .option-section-marker .mingcute-icon'),row:rect('.option-row:has(#opt-enter)'),label:rect('.option-row:has(#opt-enter) .option-heading'),select:rect('#opt-enter'),slider:rect('#opt-enterMs'),canvas:rect('.preview-grid')};
 });
 const compact=await read();
 const baseline=process.env.BASELINE_EDITOR_CSS;
 if(baseline){
  // Vite inlines local imports; retain that exact transformed prefix.
  const style=readFileSync(baseline,'utf8').replace(/^@import[^\n]*\n/gm,'');
  await page.evaluate(style=>{
   const node=[...document.querySelectorAll('style[data-vite-dev-id]')].find(e=>e.dataset.viteDevId.endsWith('/demo/styles.css'));
   if(!node)throw Error('Missing stylesheet');
   const marker=":root { color-scheme: dark; font-family: 'Segoe UI', 'Inter', system-ui, sans-serif; }";
   const offset=node.textContent.lastIndexOf(marker);
   if(offset<0)throw Error('Missing editor stylesheet boundary');
   node.textContent=node.textContent.slice(0,offset)+style;
   document.querySelector('.workspace-header').before(document.querySelector('.live-session'));
  },style);
  const previous=await read();
  assert.ok(compact.header.h<previous.header.h);
  assert.ok(compact.section.h<previous.section.h);
  assert.ok(compact.row.h<previous.row.h);
  assert.ok(compact.search.h<previous.search.h);
  assert.ok(compact.canvas.h>previous.canvas.h);
  assert.ok(parseFloat(compact.title.font)>parseFloat(previous.title.font));
  for(const k of ['tabs','sectionTitle','label','select','search'])assert.equal(compact[k].font,previous[k].font,k);
  for(const k of ['glyph','tabIcon','sectionIcon','searchIcon']){assert.equal(compact[k].w,previous[k].w,k);assert.equal(compact[k].h,previous[k].h,k);}
  assert.equal(compact.slider.h,previous.slider.h);
  console.log('Previous vs compact',JSON.stringify({header:[previous.header.h,compact.header.h],section:[previous.section.h,compact.section.h],optionRow:[previous.row.h,compact.row.h],search:[previous.search.h,compact.search.h],canvas:[previous.canvas.h,compact.canvas.h],title:[previous.title.font,compact.title.font]}));
  await page.reload();await page.locator('#edit-chat').click();
 }
 for(const width of [1600,1024,800,390,320]){
  await page.setViewportSize({width,height:815});
  if(width<=720)await page.locator('#show-settings').click();
  const geometry=await page.evaluate(()=>{
   const r=s=>{const a=document.querySelector(s).getBoundingClientRect();return {left:a.left,right:a.right,top:a.top,bottom:a.bottom,height:a.height};};
   return {header:r('.app-chrome'),brand:r('.workbench-brand'),panel:r('#overlay-inspector'),connection:r('.live-session'),search:r('#search-options'),scroll:document.documentElement.scrollWidth,tools:r('.chrome-tools')};
  });
  assert.equal(geometry.scroll,width);
  assert.ok(geometry.tools.right<=width+.5);
  assert.ok(geometry.connection.top>=geometry.panel.top&&geometry.connection.bottom<=geometry.search.top);
  if(width>720){assert.equal(geometry.brand.right,geometry.panel.right);assert.ok(geometry.header.height<=40);}
  else assert.ok(geometry.header.height<=68);
  const trigger=page.locator('#live-platform-trigger');
  await trigger.click();await page.locator('#live-platform-menu').waitFor();
  const first=page.locator('#live-platform-menu button:enabled').first();
  assert.ok(await first.isVisible());
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#live-platform-menu').isHidden());
  if(width<=720)await page.locator('#show-preview').click();
  console.log('Compact shell',width,geometry.header.height);
 }
 // Exercise the real chip component in the actual editor stylesheet, using
 // synthetic sources in an isolated list. No provider connection is opened.
 await page.setViewportSize({width:1024,height:815});
 const result=await page.evaluate(async()=>{
  const {createLiveSourceChips}=await import('/demo/live-source-chips.ts');
  const session=document.querySelector('.live-session');
  const fixture=document.createElement('div');fixture.className='live-source-chips';
  const original=session.querySelector('#live-sources');original.hidden=true;
  session.append(fixture);
  const menu=document.createElement('div');menu.className='live-source-menu';menu.hidden=true;document.body.append(menu);
  const controller=createLiveSourceChips({root:fixture,menu,onAction:()=>{},onSelect:()=>{}});
  try{
   const sources=['first_channel','second_channel','third_channel','fourth_channel'].map(channel=>({platform:'twitch',channel}));
   controller.render(sources,new Map(),null,new Set());
   const rect=fixture.getBoundingClientRect();
   const chips=[...fixture.querySelectorAll('.live-source-chip')].map(e=>e.getBoundingClientRect());
   const wrap={rows:new Set(chips.map(r=>r.top)).size,inside:chips.every(r=>r.left>=rect.left&&r.right<=rect.right&&r.bottom<=rect.bottom+.5),overflow:fixture.scrollWidth>fixture.clientWidth};
   const redundant=[...document.querySelectorAll('.option-row .option-value')].filter(e=>!e.closest('.option-row').querySelector('input[type=range]')).length;
   const readout=getComputedStyle(document.querySelector('.option-value'));
   const section=document.querySelector('.option-section:has(#opt-repeatShowCount)');
   section.open=true;
   const last=[...section.querySelectorAll(':scope > .option-row:not([hidden])')].at(-1);
   const corner=getComputedStyle(last).borderBottomLeftRadius;
   return {wrap,redundant,readoutBorder:readout.borderTopWidth,corner};
  }finally{controller.dispose();fixture.remove();menu.remove();original.hidden=false;}
 });
 assert.ok(result.wrap.rows>=2&&result.wrap.inside&&!result.wrap.overflow,JSON.stringify(result));
 assert.equal(result.redundant,0);
 assert.equal(result.readoutBorder,'0px');
 assert.ok(parseFloat(result.corner)>0);
 console.log('Inspector polish',result);
 assert.deepEqual(errors,[]);
 console.log('PASS: compact header, aligned sidebar, intact fonts/icons, connection menu, mobile settings/preview');
}finally{await browser?.close();await server.close();}
