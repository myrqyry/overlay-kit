// Real local host and separate Chromium browser contexts, using a test upstream.
import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createLiveServer} from '../../server/http';
import type {LiveSource} from '../../server/hub';
import {parseTwitchIrcLine,normalizeTwitchIrcFrame,type ChatEvent} from '@myrqyry/chatbus';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const dir=mkdtempSync(join(tmpdir(),'overlay-profile-browser-'));
let emit:((event:ChatEvent)=>void)|undefined;
const upstream:LiveSource={connect(opts){emit=opts.onEvent;opts.onStateChange?.('connected');return {close(){}};},emotes:async()=>({complete:true,emotes:{}})};
const server=await createLiveServer({port:0,root:resolve(root,'dist-demo'),configPath:join(dir,'channels.json'),profilePath:join(dir,'profiles.json'),oauthFile:join(dir,'oauth.json'),source:upstream,cosmetics:()=>({resolve:async()=>null})});
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const studio=await browser.newPage({viewport:{width:1440,height:1000}}),obs=await browser.newPage(),other=await browser.newPage();
 const errors:string[]=[];for(const p of [studio,obs,other])p.on('pageerror',(e:Error)=>errors.push(e.message));
 await studio.goto(server.address+'/?font=28&enter=none&ttl=120');
 await studio.locator('#edit-chat').click();
 await studio.locator('#source-profiles-panel').waitFor();
 await studio.locator('#source-profiles-panel summary').click();
 await studio.locator('#source-profile-name').fill('test-main');
 await studio.locator('#source-profile-publish').click();
 await studio.locator('#source-profile-status').getByText('Syncing committed edits · test-main',{exact:true}).waitFor();
 const stable=await studio.locator('#source-profile-url').evaluate((el:HTMLAnchorElement)=>el.href);
 assert.equal(stable,server.address+'/chat.html?profile=test-main');
 const immutable=await studio.locator('#chat-url').evaluate((el:HTMLAnchorElement)=>el.href);assert.ok(!immutable.includes('profile='));
 await obs.goto(stable);await other.goto(immutable);
 await obs.locator('#overlay-root[data-profile-state=connected]').waitFor();
 await fetch(server.address+'/api/live/connect',{method:'POST',headers:{Origin:server.address,'Content-Type':'application/json'},body:JSON.stringify({channel:'garden',platform:'twitch'})});
 assert.ok(emit);
 // Both isolated pages must have joined the real live socket before emitting.
 await studio.waitForFunction(async()=>{const status=await fetch('/api/live/status').then(r=>r.json());return status.clients>=3;});
 // Use existing normalized source path, not a preview-only BroadcastChannel.
 const raw=parseTwitchIrcLine('@id=profile-msg;display-name=Viewer;color=#ff55aa;user-id=1 :viewer!viewer@viewer.tmi.twitch.tv PRIVMSG #garden :Profile stays mounted');
 const event=normalizeTwitchIrcFrame(raw!,{channel:'garden',fallbackId:'unused'});
 assert.equal(event?.type,'message');emit!(event!);
 const row=obs.locator('.overlay-chat-message').filter({hasText:'Profile stays mounted'}),snapshotRow=other.locator('.overlay-chat-message').filter({hasText:'Profile stays mounted'});
 await row.waitFor();await snapshotRow.waitFor();
 await row.evaluate((el:HTMLElement)=>{(window as any).profileProbe={row:el,body:el.querySelector('.overlay-message-content')};});
 const initial=await row.evaluate((el:HTMLElement)=>getComputedStyle(el).fontSize);
 // A control-room theme change follows an attached inheriting source, but
 // does not mutate a previously copied snapshot or replace mounted rows.
 await studio.locator('#open-colorway').click();
 await studio.locator('#colorway-dialog select').selectOption('EarthBound');
 await studio.locator('[data-close-colorway]').click();
 await obs.locator('body[data-colorway="EarthBound"]').waitFor();
 assert.equal(await other.locator('body').getAttribute('data-colorway'),null);
 assert.equal(await row.evaluate((el:HTMLElement)=>el===(window as any).profileProbe.row),true);
 const themed=await fetch(server.address+'/api/profiles?view=chat&name=test-main').then(r=>r.json());
 assert.match(themed.query,/chatPalette=EarthBound/);
 await studio.locator('#search-options').fill('Message text size');
 const slider=studio.locator('#opt-font');await slider.waitFor();
 await slider.evaluate((el:HTMLElement)=>{(el as HTMLInputElement).value='34';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await obs.waitForFunction(()=>getComputedStyle((window as any).profileProbe.row).fontSize==='34px');
 assert.equal(await row.evaluate((el:HTMLElement)=>(window as any).profileProbe.row===el&&(window as any).profileProbe.body===el.querySelector('.overlay-message-content')),true);
 assert.equal(await snapshotRow.evaluate((el:HTMLElement)=>getComputedStyle(el).fontSize),initial);
 assert.equal(obs.url(),stable);
 await studio.locator('#source-profile-stop').click();
 await studio.locator('#source-profile-status').getByText('Saved · not syncing',{exact:true}).waitFor();
 await slider.evaluate((el:HTMLElement)=>{(el as HTMLInputElement).value='40';el.dispatchEvent(new Event('change',{bubbles:true}));});
 const stored=await fetch(server.address+'/api/profiles?view=chat&name=test-main').then(r=>r.json());
 assert.ok(stored.query.includes('font=34'));
 await studio.locator('#open-colorway').click();
 await studio.locator('#colorway-dialog select').selectOption('CatppuccinLatte-Green');
 await studio.locator('[data-close-colorway]').click();
 assert.equal(await obs.locator('body').getAttribute('data-colorway'),'EarthBound');
 await studio.close();
 const reconnect=await browser.newPage();await reconnect.goto(stable);await reconnect.locator('#overlay-root[data-profile-state=connected]').waitFor();
 const reconnectedRow=reconnect.locator('.overlay-chat-message').filter({hasText:'Profile stays mounted'});
 await reconnectedRow.waitFor();assert.equal(await reconnectedRow.evaluate((el:HTMLElement)=>getComputedStyle(el).fontSize),'34px');
 assert.deepEqual(errors,[]);
 console.log({stable,initial,updated:'34px',sameRow:true,immutableUnchanged:true,stopSync:true,editorClosed:true,reconnectRestored:true,inheritedThemeSynced:true,detachedThemeUnchanged:true});
}finally{await browser?.close();await server.close();rmSync(dir,{recursive:true,force:true});}
