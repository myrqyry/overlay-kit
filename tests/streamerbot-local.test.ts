// @vitest-environment node
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {WebSocket,WebSocketServer} from 'ws';
import {describe,it,expect,vi} from 'vitest';
import {createLiveServer} from '../server/http';
import type {LiveSource} from '../src/shared/live-hub';

const videoId='AbCdEfGhI12',channelId='UC1234567890123456789012';
const password='fixture-only';
const config={platform:'youtube' as const,channelName:'Fixture Channel',channelId,videoId,password};

describe('local Streamer.bot overlay source',()=>{
 it('selects only the configured room, fans out projected events and signals, and retains host ownership',async()=>{
  const upstream=new WebSocketServer({host:'127.0.0.1',port:0});
  await once(upstream,'listening');
  const addr=upstream.address();
  if(!addr||typeof addr==='string')throw Error('missing port');
  const hash=(s:string)=>createHash('sha256').update(s).digest('base64');
  upstream.on('connection',ws=>{
   const info={name:'fixture',version:'1.0.7',source:'websocketServer'};
   ws.on('message',raw=>{
    const req=JSON.parse(String(raw));
    const reply=(data:object,status='ok')=>ws.send(JSON.stringify({id:req.id,status,...data}));
    if(req.request==='Authenticate')reply({},req.authentication===hash(hash(password+'salt')+'challenge')?'ok':'error');
    else if(req.request==='GetInfo')reply({info});
    else if(req.request==='GetEvents')reply({events:{}});
    else if(req.request==='GetBroadcaster')reply({platforms:{youtube:{broadcastUserName:config.channelName,broadcastUserId:channelId}},connected:['youtube'],disconnected:[]});
    else if(req.request==='Subscribe')reply({events:req.events});
    else reply({},'error');
   });
   ws.send(JSON.stringify({request:'Hello',info,authentication:{salt:'salt',challenge:'challenge'}}));
  });
  const nativeConnect=vi.fn((input:Parameters<LiveSource['connect']>[0])=>{input.onStateChange?.('connected');return {close:()=>{}};});
  const source:LiveSource={connect:nativeConnect,emotes:async()=>({emotes:{},complete:true})};
  let host:Awaited<ReturnType<typeof createLiveServer>>|undefined;
  const clients:WebSocket[]=[];
  try{
   host=await createLiveServer({port:0,restore:false,source,streamerbot:{...config,url:'ws://127.0.0.1:'+addr.port}});
   const origin=host.address;
   const post=(route:string,body:object)=>fetch(origin+'/api/live/'+route,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
   const status=await fetch(origin+'/api/live/status').then(r=>r.json());
   expect(status).toMatchObject({streamerbotRoom:{platform:'youtube',target:videoId}});
   expect(JSON.stringify(status)).not.toContain(password);
   expect((await post('connect',{platform:'youtube',channel:videoId})).status).toBe(200);
   await vi.waitFor(()=>expect(host!.hub.status().state).toBe('connected'));
   expect(nativeConnect).not.toHaveBeenCalled();
   expect(upstream.clients.size).toBe(1);
   const open=async()=>{
    const ws=new WebSocket(origin.replace('http:','ws:')+'/live',{origin});
    clients.push(ws);
    const packets:any[]=[];
    ws.on('message',raw=>packets.push(JSON.parse(String(raw))));
    await once(ws,'open');
    return {ws,packets};
   };
   const a=await open(),b=await open(),peer=[...upstream.clients][0];
   const send=(id:string,isTest?:boolean,broadcastId=videoId)=>peer.send(JSON.stringify({
    event:{source:'YouTube',type:'Message'},timeStamp:'2026-01-02T03:04:05Z',
    data:{eventId:id,isTest,message:'relay proof',user:{id:'u1',login:'alice',name:'Alice'},broadcast:{id:broadcastId,channelId,liveChatId:'chat'}}
   }));
   send('wrong',false,videoId.toLowerCase());send('test',true);send('unknown');send('one',false);send('one',false);
   const ids=(packets:any[])=>packets.filter(p=>p.type==='event'&&p.event.type==='message').map(p=>p.event.message.id);
   await vi.waitFor(()=>expect(ids(b.packets)).toEqual(['youtube:'+videoId+':one']));
   expect(ids(a.packets)).toEqual(ids(b.packets));
   expect(b.packets).toContainEqual(expect.objectContaining({type:'signal',signal:expect.objectContaining({source:expect.objectContaining({origin:'live'}),message:expect.objectContaining({id:'one'})})}));
   expect(JSON.stringify(b.packets)).not.toContain(password);
   a.ws.close();await once(a.ws,'close');
   b.ws.close();await once(b.ws,'close');
   expect(upstream.clients.size).toBe(1); // source belongs to host, not viewers
   const c=await open();
   send('two',false);
   await vi.waitFor(()=>expect(ids(c.packets)).toContain('youtube:'+videoId+':two'));
   expect((await post('connect',{platform:'youtube',channel:videoId.toLowerCase(),combine:true})).status).toBe(200);
   expect(nativeConnect).toHaveBeenCalledOnce();
   expect(nativeConnect.mock.calls[0][0].channel).toBe(videoId.toLowerCase());
   expect((await post('disconnect',{platform:'youtube',channel:videoId})).status).toBe(200);
   await vi.waitFor(()=>expect(upstream.clients.size).toBe(0));
  }finally{
   clients.forEach(ws=>ws.terminate());await host?.close();
   for(const peer of upstream.clients)peer.terminate();
   await new Promise<void>(r=>upstream.close(()=>r()));
  }
 },10000);
});

it('rejects simultaneous Kick webhook coordination and Streamer.bot input',async()=>{
 const kick={platform:'kick' as const,channelName:'example',password};
 await expect(createLiveServer({port:0,restore:false,streamerbot:kick,kickBindings:[{
  channelName:'example',broadcasterId:'42',nativeChannelId:'43',
 }]})).rejects.toThrow(/cannot be combined/);
});

it('rejects malformed local configuration before startup',async()=>{
 const {readLocalStreamerbotConfig}=await import('../server/streamerbot-source');
 expect(readLocalStreamerbotConfig({})).toBeUndefined();
 expect(()=>readLocalStreamerbotConfig({OVERLAY_STREAMERBOT_CONFIG:'{}'})).toThrow();
 expect(()=>readLocalStreamerbotConfig({OVERLAY_STREAMERBOT_CONFIG:JSON.stringify({...config,url:'ws://example.invalid/'})})).toThrow();
});
