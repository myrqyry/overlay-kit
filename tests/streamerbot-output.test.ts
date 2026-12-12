// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { StreamerbotClient } from '@streamerbot/client';
import type { ChatEvent } from '@myrqyry/chatbus';
import type { LiveSource } from '../server/hub';
import { createLiveServer } from '../server/http';

const password='fixture-only',room={channelName:'example',channelId:'42'};
const user={platform:'twitch' as const,id:'123',username:'alice'};
const message={platform:'twitch' as const,channelName:room.channelName,channelId:room.channelId,id:'one',user,text:'hello',timestamp:Date.now(),fragments:[]};
const event:ChatEvent={...message,type:'message',origin:'live',message};
describe('native Overlay Kit Streamer.bot compatibility output',()=>{
 it('feeds the same native connection to the official client and stops delivery on source removal',async()=>{
  let emit:((event:ChatEvent)=>void)|undefined;
  const close=vi.fn();
  const source:LiveSource={connect:vi.fn(input=>{emit=input.onEvent;input.onStateChange?.('connected');return {close};}),emotes:async()=>({emotes:{},complete:true})};
  const host=await createLiveServer({port:0,restore:false,source,streamerbotOutput:{room,password,port:0}});
  if(!host.streamerbotOutputUrl){await host.close();throw Error("Compatibility output missing");}
  const port=Number(new URL(host.streamerbotOutputUrl).port);
  const client=new StreamerbotClient({host:'127.0.0.1',port,password,immediate:false,autoReconnect:false,logger:null});
  const received:unknown[]=[];
  client.on('Twitch.ChatMessage',payload=>received.push(payload));
  try{
   await client.connect();
   await vi.waitFor(()=>expect(client.authenticated).toBe(true));
   await client.subscribe({Twitch:['ChatMessage']});
   const post=(route:string,body:object)=>fetch(host.address+'/api/live/'+route,{method:'POST',headers:{origin:host.address,'content-type':'application/json'},body:JSON.stringify(body)});
   expect((await post('connect',{platform:'twitch',channel:'example'})).status).toBe(200);
   expect(source.connect).toHaveBeenCalledTimes(1);
   emit!({...event,origin:'replay'});emit!(event);
   await vi.waitFor(()=>expect(received).toHaveLength(1));
   expect(received[0]).toMatchObject({data:{messageId:'one',text:'hello'}});
   const {parseMessageFragments}=await import('@myrqyry/chatbus');
   const emote={id:'25',code:'Kappa',provider:'twitch' as const,zeroWidth:false,url:'https://static-cdn.jtvnw.net/emoticons/v2/25/default/dark/3.0'};
   const rich={...message,id:'rich',text:'😀 Kappa',fragments:parseMessageFragments('😀 Kappa',{emotes:{Kappa:emote}})};
   emit!({...event,id:'rich',message:rich});
   await vi.waitFor(()=>expect(received).toHaveLength(2));
   expect(received[1]).toMatchObject({data:{text:'😀 Kappa',emotes:[{Name:'Kappa',StartIndex:3,EndIndex:7,ImageUrl:emote.url}],parts:[{type:'text',text:'😀 '},{type:'emote',text:'Kappa',imageUrl:emote.url}]}});

   const alerts:unknown[]=[];
   client.on('Twitch.Cheer',p=>alerts.push(p));
   await client.subscribe({Twitch:['Cheer']});
   emit!({...event,id:'cheer',type:'cheer',message:undefined,data:{bits:100,quote:'Cheer100'}});
   await vi.waitFor(()=>expect(alerts).toHaveLength(1));
   expect(alerts[0]).toMatchObject({event:{source:'Twitch',type:'Cheer'},data:{bits:100,text:'Cheer100'}});

   expect((await post('disconnect',{platform:'twitch',channel:'example'})).status).toBe(200);
   expect(close).toHaveBeenCalledOnce();
   emit!({...event,id:'two',message:{...message,id:'two'}});
   await new Promise(r=>setTimeout(r,60));
   expect(received).toHaveLength(2);
  }finally{await client.disconnect();await host.close();}
 });
 it('rejects overlapping Streamer.bot input and compatibility output for the same room',async()=>{
  await expect(createLiveServer({port:0,restore:false,streamerbot:{channelName:'example',password},streamerbotOutput:{room,password,port:0}}).then(async host=>{await host.close();throw Error('Unexpectedly started');})).rejects.toThrow(/same room/i);
 });
});

it('exposes a native Kick room with explicit platform and preserves exact source isolation',async()=>{
 const {readLocalStreamerbotOutput}=await import('../server/streamerbot-output');
 const kickRoom={...room,platform:'kick' as const};
 expect(readLocalStreamerbotOutput({OVERLAY_STREAMERBOT_OUTPUT:JSON.stringify({room:kickRoom,password})})?.room).toEqual(kickRoom);
 expect(()=>readLocalStreamerbotOutput({OVERLAY_STREAMERBOT_OUTPUT:JSON.stringify({room:{...room,platform:'youtube'},password})})).toThrow();
 await expect(createLiveServer({port:0,restore:false,streamerbot:{platform:'kick',channelName:'example',password},streamerbotOutput:{room:kickRoom,password,port:0}}).then(async host=>{await host.close();throw Error('Unexpectedly started');})).rejects.toThrow(/same room/i);
 let emit:((event:ChatEvent)=>void)|undefined;
 const source:LiveSource={connect:vi.fn(input=>{emit=input.onEvent;input.onStateChange?.('connected');return {close(){}};}),emotes:async()=>({emotes:{},complete:true})};
 const host=await createLiveServer({port:0,restore:false,source,streamerbotOutput:{room:kickRoom,password,port:0}});
 const client=new StreamerbotClient({host:'127.0.0.1',port:Number(new URL(host.streamerbotOutputUrl!).port),password,immediate:false,autoReconnect:false,logger:null});
 const received:unknown[]=[];
 try{
  client.on('Kick.ChatMessage',p=>received.push(p));
  await client.connect();await vi.waitFor(()=>expect(client.authenticated).toBe(true));
  await client.subscribe({Kick:['ChatMessage']});
  const response=await fetch(host.address+'/api/live/connect',{method:'POST',headers:{origin:host.address,'content-type':'application/json'},body:JSON.stringify({platform:'kick',channel:'example'})});
  expect(response.status).toBe(200);
  const kickUser={...user,platform:'kick' as const};
  emit!({...event,platform:'kick',user:kickUser,message:{...message,platform:'kick',user:kickUser}});
  await vi.waitFor(()=>expect(received).toHaveLength(1));
  expect(received[0]).toMatchObject({event:{source:'Kick',type:'ChatMessage'},data:{messageId:'one'}});
  expect(source.connect).toHaveBeenCalledOnce();
 }finally{await client.disconnect();await host.close();}
});

it('feeds verified official YouTube chat through the existing native source with exact broadcast scope',async()=>{
 const {readLocalStreamerbotOutput}=await import('../server/streamerbot-output');
 const {createYouTubeSource}=await import('../server/hub');
 const videoId='AbCdEfGhI12',channelId='UC1234567890123456789012',liveChatId='verified-chat';
 const ytRoom={platform:'youtube' as const,channelName:'Display Channel',channelId,videoId};
 expect(readLocalStreamerbotOutput({OVERLAY_STREAMERBOT_OUTPUT:JSON.stringify({room:ytRoom,password})})?.room).toEqual(ytRoom);
 await expect(createLiveServer({port:0,restore:false,streamerbot:{platform:'youtube',channelName:'Other Label',channelId,videoId,password},streamerbotOutput:{room:ytRoom,password,port:0}}).then(async host=>{await host.close();throw Error('Unexpectedly started');})).rejects.toThrow(/same room/i);
 const realFetch=globalThis.fetch;
 const response=(data:unknown)=>new Response(JSON.stringify(data),{status:200});
 let pages=0,videoLookups=0;
 const item=(id:string,chat:string)=>({id,snippet:{type:'textMessageEvent',liveChatId:chat,publishedAt:'2026-12-11T12:00:00Z',displayMessage:id},authorDetails:{channelId:'viewer',displayName:'Viewer'}});
 vi.stubGlobal('fetch',vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=new URL(String(input));
  if(url.hostname==='127.0.0.1')return realFetch(input,init);
  if(url.hostname==='www.googleapis.com'&&url.pathname.endsWith('/videos')){
   videoLookups++;expect(url.searchParams.get('id')).toBe(videoId);
   return response({items:[{id:videoId,snippet:{channelId,channelTitle:'Provider Channel Name'},liveStreamingDetails:{activeLiveChatId:liveChatId}}]});
  }
  if(url.hostname==='www.googleapis.com'&&url.pathname.endsWith('/liveChat/messages')){
   expect(url.searchParams.get('liveChatId')).toBe(liveChatId);
   return response(++pages===1?{nextPageToken:'next',pollingIntervalMillis:100,items:[item('history',liveChatId)]}:
    {offlineAt:'2026-12-11T12:01:00Z',items:[item('other','wrong-chat'),item('live',liveChatId),{
      ...item('paid',liveChatId),snippet:{...item('paid',liveChatId).snippet,type:'superChatEvent',
        superChatDetails:{amountMicros:'2500000',currency:'USD',amountDisplayString:'$2.50',tier:2,userComment:'thanks'}}
    },{
      ...item('gift',liveChatId),snippet:{...item('gift',liveChatId).snippet,type:'membershipGiftingEvent',
        membershipGiftingDetails:{giftMembershipsCount:3,giftMembershipsLevelName:'Gold'}}
    }]});
  }
  throw Error('Unexpected fixture URL');
 }));
 let host:Awaited<ReturnType<typeof createLiveServer>>|undefined;
 let client:StreamerbotClient|undefined;
 try{
  host=await createLiveServer({port:0,restore:false,source:createYouTubeSource({apiKey:'fixture'}),streamerbotOutput:{room:ytRoom,password,port:0}});
  client=new StreamerbotClient({host:'127.0.0.1',port:Number(new URL(host.streamerbotOutputUrl!).port),password,immediate:false,autoReconnect:false,logger:null});
  const received:unknown[]=[];
  client.on('YouTube.Message',p=>received.push(p));
  const paid:unknown[]=[];client.on('YouTube.SuperChat',p=>paid.push(p));
  const gifts:unknown[]=[];client.on('YouTube.MembershipGift',p=>gifts.push(p));
  await client.connect();await vi.waitFor(()=>expect(client!.authenticated).toBe(true));
  await client.subscribe({YouTube:['Message','SuperChat','MembershipGift']});
  const res=await fetch(host.address+'/api/live/connect',{method:'POST',headers:{origin:host.address,'content-type':'application/json'},body:JSON.stringify({platform:'youtube',channel:videoId})});
  expect(res.status).toBe(200);
  await vi.waitFor(()=>expect(received).toHaveLength(1));
  expect(received[0]).toMatchObject({event:{source:'YouTube',type:'Message'},data:{eventId:'live',broadcast:{id:videoId,channelId,liveChatId}}});
  await vi.waitFor(()=>expect(paid).toHaveLength(1));
  expect(paid[0]).toMatchObject({event:{source:'YouTube',type:'SuperChat'},data:{eventId:'paid',microAmount:2500000,decimalAmount:2.5,currencyCode:'USD',message:'thanks'}});
  await vi.waitFor(()=>expect(gifts).toHaveLength(1));
  expect(gifts[0]).toMatchObject({event:{source:'YouTube',type:'MembershipGift'},data:{eventId:'gift',count:3,tier:'Gold'}});
  expect(videoLookups).toBe(1);
 }finally{await client?.disconnect();await host?.close();vi.unstubAllGlobals();}
});

it('exports official Kick alerts from the existing coordinated source, not a duplicate connection',async()=>{
 const {normalizeKickOfficialEvent}=await import('@myrqyry/chatbus');
 let input:Parameters<LiveSource['connect']>[0]|undefined;
 const source:LiveSource={connect:vi.fn(opts=>{input=opts;opts.onStateChange?.('connected');return {close(){}};}),emotes:async()=>({emotes:{},complete:true})};
 const binding={channelName:'garden',broadcasterId:'1',nativeChannelId:'20'};
 const host=await createLiveServer({port:0,restore:false,source,kickBindings:[binding],streamerbotOutput:{room:{platform:'kick',channelName:'garden',channelId:'20'},password,port:0}});
 const client=new StreamerbotClient({host:'127.0.0.1',port:Number(new URL(host.streamerbotOutputUrl!).port),password,immediate:false,autoReconnect:false,logger:null});
 const received:unknown[]=[];
 try{
  client.on('Kick.Subscription',p=>received.push(p));
  await client.connect();await vi.waitFor(()=>expect(client.authenticated).toBe(true));
  await client.subscribe({Kick:['Subscription']});
  const post=(route:string,body:object)=>fetch(host.address+'/api/live/'+route,{method:'POST',headers:{origin:host.address,'content-type':'application/json'},body:JSON.stringify(body)});
  expect((await post('connect',{platform:'kick',channel:'garden'})).status).toBe(200);
  host.kickCoordinator!.setOfficialCoverage('garden',['channel.subscription.new','channel.subscription.renewal']);
  const e=normalizeKickOfficialEvent('channel.subscription.new',{broadcaster:{user_id:1,channel_slug:'garden'},subscriber:{user_id:2,username:'fox'},duration:1,created_at:'2026-12-11T12:00:00Z',expires_at:'2027-01-11T12:00:00Z'},{id:'delivery-1',timestamp:Date.now(),broadcasterId:'1'})!;
  input!.onEvent({...e,channelId:'20',id:'public',data:{months:1}});
  expect(host.kickCoordinator!.receiveOfficial(e)).toBe(true);
  expect(host.kickCoordinator!.receiveOfficial(e)).toBe(true);
  await vi.waitFor(()=>expect(received).toHaveLength(1));
  expect(received[0]).toMatchObject({event:{source:'Kick',type:'Subscription'},data:{duration:1,user:{id:'2',login:'fox'}}});
  expect(source.connect).toHaveBeenCalledOnce();
  expect((await post('disconnect',{platform:'kick',channel:'garden'})).status).toBe(200);
  expect(host.kickCoordinator!.receiveOfficial({...e,id:'new'})).toBe(false);
 }finally{await client.disconnect();await host.close();}
});

it('exposes the explicit legacy Twitch schema via the existing host configuration',async()=>{
 const {readLocalStreamerbotOutput}=await import('../server/streamerbot-output');
 const config=readLocalStreamerbotOutput({OVERLAY_STREAMERBOT_OUTPUT:JSON.stringify({room,password,payloadSchema:'legacy-twitch'})});
 expect(config?.payloadSchema).toBe('legacy-twitch');
 expect(()=>readLocalStreamerbotOutput({OVERLAY_STREAMERBOT_OUTPUT:JSON.stringify({room,password,payloadSchema:'unknown'})})).toThrow();
 let emit:((event:ChatEvent)=>void)|undefined;
 const source:LiveSource={connect:vi.fn(input=>{emit=input.onEvent;input.onStateChange?.('connected');return {close(){}};}),emotes:async()=>({emotes:{},complete:true})};
 const host=await createLiveServer({port:0,restore:false,source,streamerbotOutput:{...config!,port:0}});
 const client=new StreamerbotClient({host:'127.0.0.1',port:Number(new URL(host.streamerbotOutputUrl!).port),password,immediate:false,autoReconnect:false,logger:null});
 const received:unknown[]=[];
 try{
  client.on('Twitch.ChatMessage',p=>received.push(p));await client.connect();
  await vi.waitFor(()=>expect(client.authenticated).toBe(true));
  expect((await client.getEvents()).events).toEqual({Twitch:['ChatMessage','ChatMessageDeleted','Follow']});
  await client.subscribe({Twitch:['ChatMessage']});
  expect((await fetch(host.address+'/api/live/connect',{method:'POST',headers:{origin:host.address,'content-type':'application/json'},body:JSON.stringify({platform:'twitch',channel:'example'})})).status).toBe(200);
  emit!(event);
  await vi.waitFor(()=>expect(received).toHaveLength(1));
  expect(received[0]).toMatchObject({data:{message:{msgId:'one',channel:'example',message:'hello'}}});
  expect(source.connect).toHaveBeenCalledOnce();
 }finally{await client.disconnect();await host.close();}
});
