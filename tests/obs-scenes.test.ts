// @vitest-environment node
import {expect,it,vi} from 'vitest';
import {WebSocketServer} from 'ws';
import {createHash} from 'node:crypto';
import {createObsSceneClient,readObsSceneConfig,selectObsScene} from '../server/obs-scenes';
import {createScenePause} from '../src/obs-scene-profile';
const hash=(s:string)=>createHash('sha256').update(s).digest('base64');
it('requires explicit loopback config and validates exact per-view mappings',()=>{
 expect(readObsSceneConfig({})).toBeUndefined();
 expect(()=>readObsSceneConfig({OVERLAY_OBS_ENABLED:'1',OVERLAY_OBS_SCENES:'{"Game":{"chat":"INVALID"}}'})).toThrow();
 const config=readObsSceneConfig({OVERLAY_OBS_ENABLED:'1',OVERLAY_OBS_SCENES:'{"BRB":{"events":"brb","pauseAlerts":true},"Game":{"chat":"game"}}'})!;
 expect(config.port).toBe(4455);
 expect(selectObsScene(config,'BRB','events','default')).toEqual({name:'brb',paused:true});
 expect(selectObsScene(config,'BRB','chat','default')).toEqual({name:'default',paused:false});
 expect(selectObsScene(config,'brb','events','default')).toEqual({name:'default',paused:false});
});
it('releases only a pause it owns',()=>{
 let paused=true;
 const p=createScenePause({pause:()=>{if(paused)return false;paused=true;return true;},resume:()=>{paused=false;return true;}});
 p.set(true);p.set(false);expect(paused).toBe(true);
 paused=false;p.set(true);expect(paused).toBe(true);p.set(false);expect(paused).toBe(false);
});
it('uses actual v5 websocket auth, read-only requests, and ignores stale initial snapshot',async()=>{
 const wss=new WebSocketServer({host:'127.0.0.1',port:0});
 await new Promise<void>(r=>wss.once('listening',r));
 const port=(wss.address() as {port:number}).port, packets:any[]=[],states:any[]=[];
 wss.on('connection',ws=>{
  ws.send(JSON.stringify({op:0,d:{rpcVersion:1,authentication:{salt:'fixture-salt',challenge:'fixture-challenge'}}}));
  ws.on('message',raw=>{
   const p=JSON.parse(String(raw));packets.push(p);
   if(p.op===1)ws.send(JSON.stringify({op:2,d:{negotiatedRpcVersion:1}}));
   if(p.op===6){
    ws.send(JSON.stringify({op:5,d:{eventType:'CurrentProgramSceneChanged',eventData:{sceneName:'BRB'}}}));
    ws.send(JSON.stringify({op:7,d:{requestId:p.d.requestId,requestType:p.d.requestType,requestStatus:{result:true},responseData:{currentProgramSceneName:'Stale'}}}));
   }
  });
 });
 const client=createObsSceneClient({port,password:'fixture-password',scenes:new Map()},s=>states.push(s));
 try{
  await vi.waitFor(()=>expect(states.at(-1)).toMatchObject({state:'ready',scene:'BRB'}));
  expect(packets[0]).toMatchObject({op:1,d:{rpcVersion:1,eventSubscriptions:6,authentication:hash(hash('fixture-passwordfixture-salt')+'fixture-challenge')}});
  expect(packets[1]).toMatchObject({op:6,d:{requestType:'GetCurrentProgramScene'}});
  expect(packets).toHaveLength(2);
  expect(states.some(s=>s.scene==='Stale')).toBe(false);
  for(const ws of wss.clients)ws.terminate();
  await vi.waitFor(()=>expect(states.at(-1)).toMatchObject({state:'unavailable',scene:null}));
 }finally{client.close();for(const ws of wss.clients)ws.terminate();await new Promise<void>(r=>wss.close(()=>r()));}
});
it('streams only derived scene-selected profiles through the actual local HTTP host',async()=>{
 const {createLiveServer}=await import('../server/http');
 const wss=new WebSocketServer({host:'127.0.0.1',port:0});await new Promise<void>(r=>wss.once('listening',r));
 let peer:import('ws').WebSocket|undefined;
 wss.on('connection',ws=>{
  peer=ws;ws.send(JSON.stringify({op:0,d:{rpcVersion:1}}));
  ws.on('message',raw=>{
   const p=JSON.parse(String(raw));
   if(p.op===1)ws.send(JSON.stringify({op:2,d:{negotiatedRpcVersion:1}}));
   if(p.op===6)ws.send(JSON.stringify({op:7,d:{requestId:p.d.requestId,requestType:p.d.requestType,requestStatus:{result:true},responseData:{currentProgramSceneName:'Game'}}}));
  });
 });
 const obs={port:(wss.address() as {port:number}).port,password:'fixture-private',scenes:new Map([['Game',{events:'game'}],['BRB',{events:'brb',pauseAlerts:true}],['Missing',{events:'missing',pauseAlerts:true}]])};
 const host=await createLiveServer({port:0,restore:false,obs,source:{connect(){return {close(){}};},emotes:async()=>({complete:true,emotes:{}})}});
 let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
 try{
  const publish=(name:string,query:string)=>fetch(host.address+'/api/profiles',{method:'POST',headers:{Origin:host.address,'Content-Type':'application/json'},body:JSON.stringify({view:'events',name,query})});
  await publish('base','eventFont=21');await publish('game','eventFont=30');await publish('brb','eventFont=45');
  expect((await fetch(host.address+'/api/obs/stream?view=events&name=base',{headers:{Origin:'https://foreign.invalid'}})).status).toBe(403);
  const stream=await fetch(host.address+'/api/obs/stream?view=events&name=base');reader=stream.body!.getReader();
  const next=async()=>JSON.parse(new TextDecoder().decode((await reader!.read()).value).trim().slice(6));
  const initial=await next();expect(initial).toMatchObject({state:'ready',name:'game',paused:false,profile:{query:'eventFont=30'}});
  expect(JSON.stringify(initial)).not.toMatch(/fixture-private|Game/);
  peer!.send(JSON.stringify({op:5,d:{eventType:'CurrentProgramSceneChanged',eventData:{sceneName:'BRB'}}}));
  expect(await next()).toMatchObject({name:'brb',paused:true,profile:{query:'eventFont=45'}});
  await publish('brb','eventFont=50');expect(await next()).toMatchObject({name:'brb',paused:true,profile:{query:'eventFont=50'}});
  peer!.send(JSON.stringify({op:5,d:{eventType:'CurrentProgramSceneChanged',eventData:{sceneName:'Missing'}}}));
  expect(await next()).toMatchObject({name:'base',paused:true,profile:{query:'eventFont=21'}});
  peer!.send(JSON.stringify({op:5,d:{eventType:'CurrentProgramSceneChanged',eventData:{sceneName:'Unknown'}}}));
  expect(await next()).toMatchObject({name:'base',paused:false,profile:{query:'eventFont=21'}});
  peer!.terminate();expect(await next()).toMatchObject({state:'unavailable',name:'base',paused:false});
 }finally{await reader?.cancel();await host.close();for(const ws of wss.clients)ws.terminate();await new Promise<void>(r=>wss.close(()=>r()));}
});
it('does not reconnect after an OBS authentication failure',async()=>{
 const wss=new WebSocketServer({host:'127.0.0.1',port:0});await new Promise<void>(r=>wss.once('listening',r));
 let connections=0;
 wss.on('connection',ws=>{
  connections++;
  ws.send(JSON.stringify({op:0,d:{rpcVersion:1,authentication:{salt:'fixture-salt',challenge:'fixture-challenge'}}}));
  ws.on('message',()=>ws.close(4009));
 });
 const states:ObsSceneStateForTest[]=[];
 const client=createObsSceneClient({port:(wss.address() as {port:number}).port,password:'fixture-wrong',scenes:new Map()},s=>states.push(s));
 try{
  await vi.waitFor(()=>expect(states.at(-1)?.state).toBe('unavailable'));
  await new Promise(r=>setTimeout(r,1150));
  expect(connections).toBe(1);
 }finally{client.close();for(const ws of wss.clients)ws.terminate();await new Promise<void>(r=>wss.close(()=>r()));}
});
type ObsSceneStateForTest=import('../server/obs-scenes').ObsSceneState;
