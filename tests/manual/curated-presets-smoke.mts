import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createLiveServer} from '../../server/http';
import {ALL_VIEW_PRESETS,listViewPresets,createStudioShowcaseBackup} from '../../src/view-presets';
import {readOptions,normalizeOptions} from '../../src/options';
import {TRIGGER_RULE_PRESETS} from '../../src/overlay-triggers';
import {EVENT_OVERRIDE_PRESETS,serializeEventOverrides} from '../../src/event-overrides';
import {EVENT_TEMPLATE_PRESETS} from '../../src/event-templates';
import {parseEditorBackup} from '../../src/editor-backup';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const dir=mkdtempSync(join(tmpdir(),'overlay-curated-presets-'));
const host=await createLiveServer({port:0,root:resolve(root,'dist-demo'),restore:false,configPath:join(dir,'channels.json'),oauthFile:join(dir,'oauth.json'),source:{connect(input){input.onStateChange?.('connected');return {close(){}};},emotes:async()=>({complete:true,emotes:{}})},cosmetics:()=>({resolve:async()=>null})});
let browser:any;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.setDefaultTimeout(8000);
 const errors:string[]=[];
 page.on('pageerror',(e:Error)=>errors.push(e.message));
 await page.route('**/*',(route:any)=>{const url=new URL(route.request().url());return url.hostname==='127.0.0.1'||url.hostname==='localhost'||url.protocol==='data:'?route.continue():route.abort();});
 await page.addInitScript(()=>localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:true,chat:true,avatars:true,events:true})));
 await page.goto(host.address);
 const urlSettings=async(view:string)=>readOptions(new URL(await page.locator('#'+view+'-url').evaluate((a:HTMLAnchorElement)=>a.href)).search,view as any);
 for(const view of ['chat','wall','avatars','events'] as const){
  await page.locator('#edit-'+view).click();
  await page.locator('#open-presets').click();
  const select=page.locator('#preset-select');
  assert.equal(await select.locator('option[value^="curated:"]').count(),listViewPresets(view).length);
  for(const preset of listViewPresets(view)){
   await select.selectOption('curated:'+preset.id);
   assert.equal(await page.locator('#delete-preset').isDisabled(),true);
   await page.locator('#load-preset').click();
   const settings=await urlSettings(view);
   for(const key of Object.keys(preset.overrides) as Array<keyof typeof settings>)assert.deepEqual(settings[key],preset.settings[key],preset.id+' '+key);
  }
  await page.getByRole('button',{name:'Close presets'}).click();
 }
 console.log('PASS all '+ALL_VIEW_PRESETS.length+' curated options load into actual Studio source URLs');
 const chooseRecipe=async(id:string,value:string)=>{
  const select=page.locator('#'+id);
  await select.evaluate((node:HTMLElement)=>{for(let el:HTMLElement|null=node;el;el=el.parentElement)if(el instanceof HTMLDetailsElement)el.open=true;});
  await select.selectOption(value);
  await select.locator('..').getByRole('button',{name:'Replace with recipe'}).click();
 };
 for(const view of ['chat','wall'] as const){
  await page.locator('#edit-'+view).click();
  for(const recipe of TRIGGER_RULE_PRESETS.filter(p=>p.view===view)){
   await chooseRecipe(view+'-trigger-recipe',recipe.id);
   const settings=await urlSettings(view);
   const key=view==='chat'?'chatTriggerRules':'wallTriggerRules';
   assert.equal(settings[key],normalizeOptions({[key]:recipe.rules})[key]);
  }
 }
 await page.locator('#edit-events').click();
 for(const recipe of EVENT_OVERRIDE_PRESETS){
  await chooseRecipe('event-override-recipe',recipe.id);
  assert.equal((await urlSettings('events')).eventOverrides,serializeEventOverrides(recipe.overrides));
 }
 for(const recipe of EVENT_TEMPLATE_PRESETS){
  await chooseRecipe('event-template-recipe',recipe.id);
  assert.equal((await urlSettings('events')).eventTemplates,normalizeOptions({eventTemplates:recipe.templates}).eventTemplates);
 }
 console.log('PASS all eleven recipe buttons update only the intended fields');
 await page.locator('#edit-avatars').click();
 await page.locator('#avatars-preview[data-preview-ready=true]').waitFor();
 await page.locator('#avatars-preview').scrollIntoViewIfNeeded();
 await page.evaluate(()=>{const f=document.querySelector<HTMLIFrameElement>('#avatars-preview')!;f.contentWindow!.postMessage({type:'overlay-kit-simulated-chat',message:{id:'mascot-sample',timestamp:Date.now(),platform:'twitch',channelName:'garden',sourceId:'preview:simulator',user:{id:'mascot-sample',name:'Fox',username:'fox',roles:[],color:'#123456',badges:[]},parts:[{type:'text',text:'hi'}]}},location.origin);});
 const mascot=page.locator('#opt-avatarMascot');
 await mascot.evaluate((node:HTMLElement)=>{for(let el:HTMLElement|null=node;el;el=el.parentElement)if(el instanceof HTMLDetailsElement)el.open=true;});
 for(const id of ['sprout','crt-buddy','lantern-spirit']){
  await mascot.selectOption(id);
  assert.equal((await urlSettings('avatars')).avatarMascot,id);
  const frame=page.frameLocator('#avatars-preview');
  await frame.locator('canvas[data-avatar-mascot="'+id+'"]').waitFor({state:'attached'});
  const target={sprout:[184,107,75],'crt-buddy':[75,85,99],'lantern-spirit':[60,44,39]}[id]!;
  await page.waitForFunction(({id,target}:{id:string;target:number[]})=>{const c=document.querySelector<HTMLIFrameElement>('#avatars-preview')?.contentDocument?.querySelector<HTMLCanvasElement>('canvas[data-avatar-mascot="'+id+'"]');if(!c||!c.width||!c.height)return false;const d=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data;for(let i=0;i<d.length;i+=4)if(d[i]===target[0]&&d[i+1]===target[1]&&d[i+2]===target[2]&&d[i+3]===255)return true;return false;},{id,target});
 }
 console.log('PASS three mascot options render distinct body-color pixels in real preview canvas');
 const response=await page.request.get(new URL('presets/studio-showcase-backup.json',host.address).href);
 assert.equal(response.ok(),true);
 assert.deepEqual(parseEditorBackup(await response.json()),createStudioShowcaseBackup());
 await page.locator('#composite-preview').click();
 await page.locator('#look-kits-open').click();
 assert.equal(await page.locator('#look-gallery button').count(),16);
 await page.locator('#look-kits-dialog').getByRole('button',{name:'Close',exact:true}).click();
 await page.locator('#arrange-stage').click();
 await page.locator('#stage-compositions-open').click();
 assert.equal(await page.locator('#stage-template-select option').count(),10);
 await page.locator('#stage-template-select').selectOption('title-safe-broadcast');
 assert.equal(await page.locator('#stage-template-preview figure').count(),2);
 await page.locator('#stage-template-both').check();
 await page.locator('#stage-template-apply').click();
 assert.deepEqual(errors,[]);
 console.log('PASS hosted showcase JSON, 16 look cards, nine layouts and title-safe stage application');
}finally{await browser?.close();await host.close();rmSync(dir,{recursive:true,force:true});}
