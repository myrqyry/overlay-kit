// @vitest-environment node
import {describe,it,expect} from 'vitest';
import {mkdtempSync,rmSync,chmodSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPairSync,sign} from 'node:crypto';
import {WebSocket} from 'ws';
import {createStandaloneHost,readStandaloneKickConfig} from '../server/standalone';
import type {LiveServerOptions} from '../server/http';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const fetcher:typeof fetch=async(input,init)=>{
 const url=String(input);
 if(url==='https://id.kick.com/oauth/token')return Response.json({access_token:'fixture-token',scope:['user:read','channel:read','events:subscribe'],expires_in:3600});
 if(url==='https://api.kick.com/public/v1/users')return Response.json({data:[{user_id:1}]});
 if(url==='https://api.kick.com/public/v1/channels')return Response.json({data:[{broadcaster_user_id:1,slug:'garden'}]});
 if(url==='https://kick.com/api/v2/channels/garden')return Response.json({id:20,user_id:1,slug:'garden'});
 if(url.startsWith('https://api.kick.com/public/v1/events/subscriptions')&&init?.method==='GET')return Response.json({data:[{id:'registered',event:'channel.followed',version:1,method:'webhook',broadcaster_user_id:1}]});
 throw Error('Unexpected fixture API call');
};
const fixtureOptions=(dir:string):LiveServerOptions=>({port:0,restore:false,oauthFile:join(dir,'oauth.json'),kickClient:{clientId:'fixture',clientSecret:'secret'},oauthFetch:fetcher,source:{connect(input){input.onStateChange?.('connected');return {close(){}};},emotes:async()=>({complete:true,emotes:{}})}});
describe('standalone Kick host',()=>{
 it('requires explicit complete configuration; no accidental provisioning by environment',()=>{
  expect(readStandaloneKickConfig({})).toBeUndefined();
  expect(()=>readStandaloneKickConfig({OVERLAY_KICK_WEBHOOK_PORT:'5221'})).toThrow();
  expect(()=>readStandaloneKickConfig({OVERLAY_KICK_WEBHOOK_ENABLED:'1'})).toThrow();
  expect(()=>readStandaloneKickConfig({OVERLAY_KICK_WEBHOOK_ENABLED:'1',OVERLAY_KICK_WEBHOOK_PORT:'5219',OVERLAY_KICK_WEBHOOK_STATE_DIR:'relative'})).toThrow();
  expect(readStandaloneKickConfig({OVERLAY_KICK_WEBHOOK_ENABLED:'1',OVERLAY_KICK_WEBHOOK_PORT:'5221',OVERLAY_KICK_WEBHOOK_STATE_DIR:'/tmp/private'})).toMatchObject({port:5221,stateDir:'/tmp/private'});
 });
 it('composes real HTTP ingress, auth, registry, ledger, and relay; shuts down both listeners',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'kick-standalone-'));
  const host=await createStandaloneHost(fixtureOptions(dir),{port:0,stateDir:dir,events:['channel.followed'],loadKey:async()=>publicKey});
  let ws:WebSocket|undefined;
  try{
   const base=host.address,ingress=host.kickWebhookAddress!;
   expect(new URL(ingress).hostname).toBe('127.0.0.1');expect(ingress).not.toBe(base);
   expect((await fetch(ingress+'/api/oauth/status')).status).toBe(404);
   const headers={origin:base,'content-type':'application/json'};
   const start=await fetch(base+'/api/oauth/start',{method:'POST',headers,body:JSON.stringify({provider:'kick'})}).then(r=>r.json());
   const state=new URL(start.url).searchParams.get('state');
   await fetch(base+'/api/oauth/callback?state='+state+'&code=fixture',{redirect:'manual'});
   host.live.hub.addSource('garden','kick');
   expect((await fetch(base+'/api/oauth/status').then(r=>r.json())).kickSubscriptions.state).toBe('registered');
   const signals:unknown[]=[];
   ws=new WebSocket(base.replace('http','ws')+'/live',{origin:base});
   ws.on('message',raw=>{const packet=JSON.parse(raw.toString());if(packet.type==='signal'&&packet.signal.event.type==='follow')signals.push(packet.signal);});
   await new Promise<void>((ok,bad)=>{ws!.once('open',ok);ws!.once('error',bad);});
   const id='fixture-follow',time=new Date().toISOString(),body=Buffer.from(JSON.stringify({broadcaster:{user_id:1,channel_slug:'garden'},follower:{user_id:2,username:'owl'}}));
   const signed={'content-type':'application/json','kick-event-message-id':id,'kick-event-message-timestamp':time,'kick-event-type':'channel.followed','kick-event-version':'1','kick-event-subscription-id':'registered','kick-event-signature':sign('RSA-SHA256',Buffer.concat([Buffer.from(id+'.'+time+'.'),body]),privateKey).toString('base64')};
   for(let i=0;i<2;i++)expect((await fetch(ingress+'/webhooks/kick',{method:'POST',headers:signed,body})).status).toBe(204);
   await new Promise(r=>setTimeout(r,50));expect(signals).toHaveLength(1);
   expect((signals[0] as any).actor.username).toBe('owl');
   expect((await fetch(base+'/webhooks/kick',{method:'POST',headers:signed,body})).status).not.toBe(204);
   expect((await host.close())).toBeUndefined();
   await expect(fetch(ingress)).rejects.toThrow();await expect(fetch(base)).rejects.toThrow();
  }finally{ws?.terminate();await host.close();rmSync(dir,{recursive:true,force:true});}
 });
 it('rejects concurrent use of the same state and releases resources after startup failure',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'kick-standalone-lock-'));
  const config={port:0,stateDir:dir,events:['channel.followed'] as const,loadKey:async()=>publicKey};
  try{
   const host=await createStandaloneHost(fixtureOptions(dir),config);
   try{
    await expect(createStandaloneHost(fixtureOptions(dir),config)).rejects.toThrow();
   }finally{await host.close();}
   const occupied=await createStandaloneHost(fixtureOptions(dir));
   try{
    await expect(createStandaloneHost({...fixtureOptions(dir),port:Number(new URL(occupied.address).port)},config)).rejects.toThrow();
    const recovered=await createStandaloneHost(fixtureOptions(dir),config);
    await recovered.close();
   }finally{await occupied.close();}
   chmodSync(dir,0o755);
   await expect(createStandaloneHost(fixtureOptions(dir),config)).rejects.toThrow('private');
  }finally{rmSync(dir,{recursive:true,force:true});}
 });
});
