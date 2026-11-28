// @vitest-environment node
import {describe,it,expect} from 'vitest';
import {createLiveServer} from '../server/http';
import type {LiveSource} from '../server/hub';
describe('Twitch subscription status projection',()=>{
 it('reports confirmed active types independently of chat state, ignores removed source callbacks and clears on reconnect',async()=>{
  let callbacks:Parameters<LiveSource['connect']>[0]|undefined;
  const source:LiveSource={connect(opts){callbacks=opts;opts.onStateChange?.('connected');return {close(){}};},emotes:async()=>({complete:true,emotes:{}})};
  const server=await createLiveServer({source,restore:false,port:0,cosmetics:()=>({resolve:async()=>null})});
  try{
   const post=(path:string,body:unknown)=>fetch(server.address+path,{method:'POST',headers:{Origin:server.address,'Content-Type':'application/json'},body:JSON.stringify(body)});
   await post('/api/live/connect',{platform:'twitch',channel:'garden'});
   callbacks!.onEventSubHealth?.({reason:'degraded',active:['channel.chat.message','channel.follow']});
   let status=await fetch(server.address+'/api/live/status').then(r=>r.json());
   expect(status.status.sources[0]).toMatchObject({state:'connected',eventSub:{reason:'degraded',active:['channel.chat.message','channel.follow']}});
   callbacks!.onStateChange?.('reconnecting');
   status=await fetch(server.address+'/api/live/status').then(r=>r.json());
   expect(status.status.sources[0].eventSub).toBeUndefined();
   const old=callbacks!;
   await post('/api/live/disconnect',{platform:'twitch',channel:'garden'});
   old.onEventSubHealth?.({reason:'subscribed',active:['channel.follow']});
   expect((await fetch(server.address+'/api/live/status').then(r=>r.json())).status.sources).toEqual([]);
  }finally{await server.close();}
 });
});
