// @vitest-environment node
import {it,expect} from 'vitest';
import {WebSocket} from 'ws';
import {createLiveServer} from '../server/http';
import {createEventInspector} from '../server/event-inspector';
import {parseTwitchIrcLine,normalizeTwitchIrcFrame} from '@myrqyry/chatbus';
import type {LiveSource} from '../server/hub';
import type {SocialSignalV1} from '@myrqyry/chatbus';

const signal:SocialSignalV1={schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'live'},event:{type:'message',id:'private-id',occurredAtMs:1,receivedAtMs:1},actor:{platform:'twitch',username:'private-viewer'},message:{id:'private-id',text:'private-text'}};
it('retains only bounded evidence, separates provenance and never retains payloads',()=>{
 const inspector=createEventInspector(()=>1000);
 for(let i=0;i<150;i++)inspector.observe(signal,{queued:1,filtered:2,failed:0});
 inspector.observe({...signal,source:{...signal.source,origin:'test'}},{queued:0,filtered:0,failed:1});
 const report=inspector.snapshot([],0);
 expect(report.recent).toHaveLength(100);
 expect(report.recent[0]).toMatchObject({sequence:151,origin:'test',queued:0,failed:1});
 expect(report.recent[99].sequence).toBe(52);
 expect(JSON.stringify(report)).not.toMatch(/private-id|private-viewer|private-text/);
});
it('observes actual normalized relay routing without subscribing or accepting writes',async()=>{
 let callbacks!:Parameters<LiveSource['connect']>[0];
 const source:LiveSource={connect(input){callbacks=input;input.onStateChange?.('connected');return {close(){}};},emotes:async()=>({complete:true,emotes:{}})};
 const host=await createLiveServer({port:0,restore:false,source,eventInspector:true,cosmetics:()=>({resolve:async()=>null})});
 const clients:WebSocket[]=[];
 try{
  const path=host.address+'/api/live/inspector';
  const get=()=>fetch(path).then(r=>r.json());
  expect((await fetch(path,{headers:{Origin:'https://foreign.invalid'}})).status).toBe(403);
  expect((await fetch(path,{method:'POST'})).status).toBe(405);
  await fetch(host.address+'/api/live/connect',{method:'POST',headers:{Origin:host.address,'Content-Type':'application/json'},body:JSON.stringify({channel:'garden'})});
  callbacks.onEventSubHealth?.({reason:'degraded',active:['channel.chat.message']});
  for(const topics of ['chat','signals']){
   const ws=new WebSocket(host.address.replace('http:','ws:')+'/live?topics='+topics,{origin:host.address});
   clients.push(ws);await new Promise<void>((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
  }
  const frame=parseTwitchIrcLine('@id=secret-message;display-name=Viewer;user-id=secret-user :viewer!viewer@viewer.tmi.twitch.tv PRIVMSG #garden :secret-text')!;
  callbacks.onEvent(normalizeTwitchIrcFrame(frame,{channel:'garden',fallbackId:'unused'})!);
  const report=await get();
  expect(report.clients).toBe(2);
  expect(report.sources[0]).toMatchObject({channel:'garden',state:'connected',eventSub:{reason:'degraded',active:['channel.chat.message']}});
  expect(report.recent[0]).toMatchObject({kind:'message',platform:'twitch',channel:'garden',queued:1,filtered:1,failed:0});
  expect(JSON.stringify(report)).not.toMatch(/secret-message|secret-user|secret-text/);
  callbacks.onEvent({type:'follow',id:'f',platform:'twitch',channelName:'garden',timestamp:Date.now()});
  expect((await get()).recent[0]).toMatchObject({kind:'follow',queued:1,filtered:1});
 }finally{for(const ws of clients)ws.terminate();await host.close();}
});
