import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createLiveServer} from '../../server/http';
import type {LiveSource} from '../../server/hub';
import {parseTwitchEventSubFrame,normalizeTwitchEventSubNotification,type ChatEvent} from '@myrqyry/chatbus';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const dir=mkdtempSync(join(tmpdir(),'overlay-charity-relay-'));
let emit:((e:ChatEvent)=>void)|undefined,sequence=0;
const upstream:LiveSource={connect(opts){emit=opts.onEvent;opts.onStateChange?.('connected');return {close(){}};},emotes:async()=>({complete:true,emotes:{}})};
const server=await createLiveServer({port:0,root:resolve(root,'dist-demo'),configPath:join(dir,'channels.json'),profilePath:join(dir,'profiles.json'),oauthFile:join(dir,'oauth.json'),source:upstream,cosmetics:()=>({resolve:async()=>null})});
function send(type:string,event:Record<string,unknown>){
 const env=parseTwitchEventSubFrame(JSON.stringify({metadata:{message_id:'delivery-'+sequence++,message_type:'notification',message_timestamp:new Date().toISOString(),subscription_type:type},payload:{event}}))!;
 const normalized=normalizeTwitchEventSubNotification(env);assert.ok(normalized);emit!(normalized);
}
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const obs=await browser.newPage(),errors:string[]=[];
 obs.on('pageerror',(e:Error)=>errors.push(e.message));
 await obs.goto(server.address+'/events.html?eventShoutouts=1&eventAdBreaks=1&eventPalette=EarthBound&eventDuration=1&eventMotion=none&eventExit=none');
 await obs.waitForFunction(async()=>{const s=await fetch('/api/live/status').then(r=>r.json());return s.clients>=1;});
 await fetch(server.address+'/api/live/connect',{method:'POST',headers:{Origin:server.address,'Content-Type':'application/json'},body:JSON.stringify({platform:'twitch',channel:'garden'})});assert.ok(emit);
 const channel={broadcaster_user_id:'1',broadcaster_user_login:'garden'};
 send('channel.shoutout.receive',{...channel,from_broadcaster_user_id:'2',from_broadcaster_user_login:'fox',viewer_count:43});
 await obs.locator('.overlay-event-message').getByText('fox gave the channel a shoutout!',{exact:true}).waitFor();
 assert.equal(await obs.locator('.overlay-event-alert').getAttribute('data-event-type'),'shoutout');
 assert.equal(await obs.locator('body').getAttribute('data-colorway'),'EarthBound');
 send('channel.shoutout.create',{...channel,to_broadcaster_user_id:'3',to_broadcaster_user_login:'owl',viewer_count:12});
 await obs.locator('.overlay-event-message').getByText('Shoutout to owl!',{exact:true}).waitFor();
 send('channel.ad_break.begin',{...channel,duration_seconds:90,started_at:new Date().toISOString(),is_automatic:true});
 await obs.locator('.overlay-event-message').getByText('A 90-second ad break started.',{exact:true}).waitFor();
 assert.equal(await obs.locator('.overlay-event-alert').getAttribute('data-event-type'),'ad-break');
 assert.deepEqual(errors,[]);
 console.log({incomingShoutout:true,outgoingShoutout:true,adBreak:true,productionRelay:true,colorwayRetained:true});
}finally{await browser?.close();await server.close();rmSync(dir,{recursive:true,force:true});}
