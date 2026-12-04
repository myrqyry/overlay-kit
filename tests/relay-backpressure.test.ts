// @vitest-environment node
import {expect,it,vi} from 'vitest';
import {WebSocket} from 'ws';
import type {ChatEvent} from '@myrqyry/chatbus';
import {createLiveServer} from '../server/http';
import {createHostedLiveServer} from '../server/hosted';
import type {LiveSource} from '../server/hub';

for(const hosted of [false,true]){
 it(`isolates a paused TCP client without interrupting ${hosted?'hosted room':'local'} chat`,async()=>{
  let sink:((event:ChatEvent)=>void)|undefined;
  const close=vi.fn();
  const source:LiveSource={
   connect(options){sink=options.onEvent;options.onStateChange?.('connected');return {close};},
   emotes:async()=>({complete:true,emotes:{}}),
  };
  const options={source,cosmetics:()=>({resolve:async()=>null})};
  const local=hosted?undefined:await createLiveServer({...options,port:0,restore:false});
  const remote=hosted?createHostedLiveServer({...options,platform:'kick',channel:'demo'}):undefined;
  if(remote)await new Promise<void>(resolve=>remote.listen(0,'127.0.0.1',resolve));
  const address=local?.address??'http://127.0.0.1:'+(remote!.address() as {port:number}).port;
  const path=hosted?'/api/live?platform=kick&channel=demo':'/live';
  const clients:WebSocket[]=[];
  const open=async()=>{
   const ws=new WebSocket(address.replace('http:','ws:')+path,{origin:address});
   clients.push(ws);
   await new Promise<void>((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
   return ws;
  };
  try{
   const slow=await open(),healthy=await open();
   if(local)expect((await fetch(address+'/api/live/connect',{method:'POST',headers:{Origin:address,'Content-Type':'application/json'},body:JSON.stringify({platform:'kick',channel:'demo'})})).status).toBe(200);
   await vi.waitFor(()=>expect(sink).toBeTypeOf('function'));
   const received:string[]=[];
   healthy.on('message',raw=>{
    const p=JSON.parse(String(raw));
    if(p.type==='event'&&p.event.type==='message')received.push(p.event.message.id);
   });
   slow.pause();
   const text='x'.repeat(16*1024);
   const count=600;
   for(let i=0;i<count;){
    const end=i+4;
    for(;i<end;i++){
     // Synthetic normalized provider input; no live provider traffic.
     sink!({type:'message',platform:'kick',channelName:'demo',timestamp:Date.now(),
      message:{id:'load-'+i,platform:'kick',channelName:'demo',timestamp:Date.now(),
       user:{platform:'kick',username:'fixture'},text,fragments:[{type:'text',text}]}});
    }
    await vi.waitFor(()=>expect(received).toHaveLength(i),{interval:1,timeout:1000});
   }
   const closed=new Promise<number>(resolve=>slow.once('close',resolve));
   slow.resume();
   expect(await Promise.race([closed,new Promise(resolve=>setTimeout(()=>resolve(-1),2000))])).toBe(1006);
   expect(received).toEqual(Array.from({length:count},(_,i)=>'kick:demo:load-'+i));
   expect(healthy.readyState).toBe(WebSocket.OPEN);
   expect(close).not.toHaveBeenCalled();
   // A new consumer can join without replacing the shared upstream.
   const joined=await open();
   const joinedIds:string[]=[];
   joined.on('message',raw=>{
    const p=JSON.parse(String(raw));
    if(p.type==='event'&&p.event.type==='message')joinedIds.push(p.event.message.id);
   });
   sink!({type:'message',platform:'kick',channelName:'demo',timestamp:Date.now(),
    message:{id:'after-rejoin',platform:'kick',channelName:'demo',timestamp:Date.now(),
     user:{platform:'kick',username:'fixture'},text:'rejoined',fragments:[{type:'text',text:'rejoined'}]}});
   await vi.waitFor(()=>expect(joinedIds).toContain('kick:demo:after-rejoin'),{timeout:1000});
   expect(joined.readyState).toBe(WebSocket.OPEN);
   expect(close).not.toHaveBeenCalled();
   console.log('Real paused TCP consumer isolated;',received.length,'ordered messages delivered');
  }finally{
   for(const ws of clients){ws.resume();ws.terminate();}
   if(local)await local.close();
   if(remote)await new Promise<void>(resolve=>remote.close(()=>resolve()));
  }
 },15000);
}
