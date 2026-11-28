// @vitest-environment node
import {describe,it,expect,vi} from 'vitest';
import {verifyKickAccountIdentity} from '../server/kick-account-identity';
import {createLiveServer} from '../server/http';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const token='fixture-user-token';
const fetcherFor=(owner=1)=>vi.fn<typeof fetch>(async(input,init)=>{
 const url=String(input);
 if(url==='https://id.kick.com/oauth/token')return Response.json({access_token:token,scope:['user:read','channel:read','events:subscribe'],expires_in:3600});
 if(url==='https://api.kick.com/public/v1/users')return Response.json({data:[{user_id:1,name:'Garden'}]});
 if(url==='https://api.kick.com/public/v1/channels')return Response.json({data:[{broadcaster_user_id:1,slug:'garden'}]});
 if(url==='https://kick.com/api/v2/channels/garden'){
  expect(new Headers(init?.headers).has('authorization')).toBe(false);
  return Response.json({id:20,user_id:owner,slug:'garden',user:{id:owner},chatroom:{id:30}});
 }
 throw Error('Unexpected URL');
});
describe('verified Kick account identity',()=>{
 it('joins authenticated owner and channel to separate native channel ID without sharing bearer with native endpoint',async()=>{
  const fetcher=fetcherFor();
  expect(await verifyKickAccountIdentity({accessToken:token,fetcher})).toEqual({channelName:'garden',broadcasterId:'1',nativeChannelId:'20'});
  expect(fetcher).toHaveBeenCalledTimes(3);
  for(const call of fetcher.mock.calls.slice(0,2))expect(new Headers(call[1]?.headers).get('authorization')).toBe('Bearer '+token);
 });
 it('rejects conflicting native owner rather than guessing from slug',async()=>{
  await expect(verifyKickAccountIdentity({accessToken:token,fetcher:fetcherFor(2)})).rejects.toThrow();
 });
 it('verifies the identity on local authorization, clears on disconnect, and never provisions from sign-in alone',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'kick-account-identity-')),fetcher=fetcherFor();
  const server=await createLiveServer({port:0,restore:false,oauthFile:join(dir,'oauth.json'),oauthFetch:fetcher,kickClient:{clientId:'fixture',clientSecret:'secret'}});
  try{
   const base=server.address,headers={origin:base,'content-type':'application/json'};
   const start=await fetch(base+'/api/oauth/start',{method:'POST',headers,body:JSON.stringify({provider:'kick'})}).then(r=>r.json());
   const state=new URL(start.url).searchParams.get('state');
   expect((await fetch(base+'/api/oauth/callback?state='+state+'&code=fixture',{redirect:'manual'})).headers.get('location')).toBe(base+'/?oauth=connected');
   const status=await fetch(base+'/api/oauth/status').then(r=>r.json());
   expect(status.kickIdentity).toEqual({state:'verified',channelName:'garden',eventsGranted:true});
   expect(JSON.stringify(status)).not.toContain(token);
   expect(fetcher.mock.calls.some(c=>String(c[0]).includes('/events/subscriptions'))).toBe(false);
   expect((await fetch(base+'/api/oauth/disconnect',{method:'POST',headers,body:JSON.stringify({provider:'kick'})})).status).toBe(200);
   expect((await fetch(base+'/api/oauth/status').then(r=>r.json())).kickIdentity).toEqual({state:'disconnected',eventsGranted:false});
  }finally{await server.close();rmSync(dir,{recursive:true,force:true});}
 });
});

it('does not restore identity from an in-flight verification after sign-out',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'kick-account-race-'));
 const baseFetcher=fetcherFor();
 let started!:()=>void,finish!:()=>void;
 const waiting=new Promise<void>(r=>{started=r;});
 const gate=new Promise<void>(r=>{finish=r;});
 let delay=false;
 const fetcher:typeof fetch=async(input,init)=>{
  if(delay&&String(input)==='https://kick.com/api/v2/channels/garden'){started();await gate;}
  return baseFetcher(input,init);
 };
 const server=await createLiveServer({port:0,restore:false,oauthFile:join(dir,'oauth.json'),oauthFetch:fetcher,kickClient:{clientId:'fixture',clientSecret:'secret'}});
 try{
  const base=server.address,headers={origin:base,'content-type':'application/json'};
  const start=await fetch(base+'/api/oauth/start',{method:'POST',headers,body:JSON.stringify({provider:'kick'})}).then(r=>r.json());
  const state=new URL(start.url).searchParams.get('state');
  await fetch(base+'/api/oauth/callback?state='+state+'&code=fixture',{redirect:'manual'});
  expect(server.verifiedKickBinding()?.broadcasterId).toBe('1');
  delay=true;
  const refresh=fetch(base+'/api/oauth/kick/identity',{method:'POST',headers,body:'{}'});
  await waiting;
  const logout=await fetch(base+'/api/oauth/disconnect',{method:'POST',headers,body:JSON.stringify({provider:'kick'})});
  expect(logout.status).toBe(200);
  finish();await refresh;
  expect(server.verifiedKickBinding()).toBeUndefined();
  expect((await fetch(base+'/api/oauth/status').then(r=>r.json())).kickIdentity.state).toBe('disconnected');
 }finally{finish();await server.close();rmSync(dir,{recursive:true,force:true});}
});

it('provisions only on opt-in host, binds existing native source, clears registry and removes only owned registration on sign-out',async()=>{
 const {createKickSubscriptionRegistry}=await import('@myrqyry/chatbus/server');
 const {normalizeKickOfficialEvent,normalizeKickEvent}=await import('@myrqyry/chatbus');
 const dir=mkdtempSync(join(tmpdir(),'kick-host-http-')),registry=createKickSubscriptionRegistry();
 const baseFetcher=fetcherFor(),rows=[{id:'existing',event:'channel.followed',version:1,method:'webhook',broadcaster_user_id:1}];
 const fetcher:typeof fetch=async(input,init)=>{
  const url=String(input);
  if(url==='https://id.kick.com/oauth/token'&&String(init?.body).includes('grant_type=client_credentials'))return Response.json({access_token:'app-token'});
  if(url.startsWith('https://api.kick.com/public/v1/events/subscriptions')){
   if(init?.method==='POST'){
    rows.push({id:'new',event:'kicks.gifted',version:1,method:'webhook',broadcaster_user_id:1});
    return Response.json({data:[{name:'kicks.gifted',version:1,subscription_id:'new'}]});
   }
   if(init?.method==='DELETE'){expect(new URL(url).searchParams.getAll('id')).toEqual(['new']);rows.pop();return new Response(null,{status:204});}
   return Response.json({data:rows});
  }
  return baseFetcher(input,init);
 };
 let connections=0;
 const server=await createLiveServer({port:0,restore:false,oauthFile:join(dir,'oauth.json'),oauthFetch:fetcher,kickClient:{clientId:'fixture',clientSecret:'secret'},kickWebhookHost:{registry,ownershipFile:join(dir,'owned.json'),events:['channel.followed','kicks.gifted']},source:{connect(input){connections++;input.onStateChange?.('connected');return {close(){}};},emotes:async()=>({complete:true,emotes:{}})}});
 try{
  server.hub.addSource('garden','kick');
  const base=server.address,headers={origin:base,'content-type':'application/json'};
  const start=await fetch(base+'/api/oauth/start',{method:'POST',headers,body:JSON.stringify({provider:'kick'})}).then(r=>r.json());
  const state=new URL(start.url).searchParams.get('state');
  await fetch(base+'/api/oauth/callback?state='+state+'&code=fixture',{redirect:'manual'});
  expect(registry.resolve('new')?.broadcasterId).toBe('1');
  const status=await fetch(base+'/api/oauth/status').then(r=>r.json());
  expect(status.kickSubscriptions).toMatchObject({state:'registered',owned:1});
  const event=normalizeKickOfficialEvent('channel.followed',{broadcaster:{user_id:1,channel_slug:'garden'},follower:{user_id:2,username:'fox'}},{id:'delivery',timestamp:Date.now(),broadcasterId:'1'})!;
  expect(server.kickCoordinator?.receiveOfficial(event)).toBe(true);
  expect(connections).toBe(1);
  await fetch(base+'/api/oauth/disconnect',{method:'POST',headers,body:JSON.stringify({provider:'kick'})});
  expect(registry.resolve('new')).toBeUndefined();expect(rows.map(r=>r.id)).toEqual(['existing']);
  expect(server.kickCoordinator?.receiveOfficial(event)).toBe(false);
  expect(connections).toBe(1);
 }finally{await server.close();rmSync(dir,{recursive:true,force:true});}
});
