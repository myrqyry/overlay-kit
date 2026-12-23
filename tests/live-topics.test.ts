// @vitest-environment node
import {it,expect,vi} from 'vitest';
import {WebSocket} from 'ws';
import {createLiveServer} from '../server/http';
import {createHostedLiveServer} from '../server/hosted';
import {createSharedBrowserTransport,type SharedPacket} from '../src/shared-browser-transport';
import {normalizeTwitchIrcFrame,parseTwitchIrcLine,type ChatEvent} from '@myrqyry/chatbus';
import {topicsForView,parseLiveTopics} from '../src/live-topics';

it('validates four topics and preserves legacy and local pin behavior',()=>{
 expect(parseLiveTopics(null)).toEqual(['chat','cosmetics','signals','moderation']);
 expect(parseLiveTopics('signals,moderation')).toEqual(['signals','moderation']);
 for(const bad of ['', 'chat,unknown','chat,chat',' chat'])expect(parseLiveTopics(bad)).toBeNull();
 expect(topicsForView('events')).toEqual(['signals','moderation']);
 expect(topicsForView('events',true)).toEqual(['chat','signals','moderation']);
});
function message(i:number){return normalizeTwitchIrcFrame(parseTwitchIrcLine(`@id=m${i};display-name=Viewer;user-id=42 :viewer!viewer@viewer.tmi.twitch.tv PRIVMSG #garden :hello ${i}`)!,{channel:'garden',fallbackId:'unused'})!;}
for(const mode of ['local','hosted'] as const)it(mode+' scopes a burst, moderation and cosmetics without extra upstreams',async()=>{
 let emit:((event:ChatEvent)=>void)|undefined;
 const connect=vi.fn((opts:any)=>{emit=opts.onEvent;opts.onStateChange?.('connected');return {close(){}};});
 const resolve=vi.fn(async()=>null);
 const opts={source:{connect,emotes:async()=>({emotes:{},complete:true})},cosmetics:()=>({resolve})};
 const local=mode==='local'?await createLiveServer({...opts,port:0,restore:false}):undefined;
 const hosted=mode==='hosted'?createHostedLiveServer({...opts,channel:'garden'}):undefined;
 if(hosted)await new Promise<void>(r=>hosted.listen(0,'127.0.0.1',r));
 const address=local?.address??'http://127.0.0.1:'+(hosted!.address() as {port:number}).port;
 const url=address.replace('http:','ws:')+(local?'/live?':'/api/live?channel=garden&');
 const sockets:WebSocket[]=[];
 const open=async(query:string)=>{const ws=new WebSocket(url+query,{origin:address});sockets.push(ws);const packets:any[]=[];ws.on('message',data=>packets.push(JSON.parse(String(data))));await new Promise<void>((r,j)=>{ws.once('open',r);ws.once('error',j);});return {ws,packets};};
 try{
  const events=await open('topics=signals,moderation');const wall=await open('topics=chat,signals,moderation');
  if(local)local.hub.addSource('garden','twitch');
  await vi.waitFor(()=>expect(emit).toBeTypeOf('function'));
  for(let i=0;i<1000;i++)emit!(message(i));
  emit!({type:'raid',platform:'twitch',channelName:'garden',timestamp:Date.now(),user:{platform:'twitch',id:'r',username:'raider'},data:{count:25}});
  emit!({type:'message-delete',platform:'twitch',channelName:'garden',timestamp:Date.now(),data:{messageId:'m999'}});
  await vi.waitFor(()=>expect(events.packets.some(p=>p.event?.type==='delete')).toBe(true));
  await vi.waitFor(()=>expect(wall.packets.filter(p=>p.event?.type==='message')).toHaveLength(1000));
  expect(events.packets.filter(p=>p.event?.type==='message'||p.signal?.event?.type==='message')).toHaveLength(0);
  expect(events.packets.some(p=>p.signal?.event?.type==='raid')).toBe(true);
  expect(events.ws.readyState).toBe(WebSocket.OPEN);expect(resolve).not.toHaveBeenCalled();
  const late=await open('topics=signals,moderation');const full=await open('');
  emit!(message(1001));await vi.waitFor(()=>expect(resolve).toHaveBeenCalled());
  await vi.waitFor(()=>expect(full.packets.some(p=>p.event?.type==='message')).toBe(true));
  expect(late.packets.some(p=>p.event?.type==='message')).toBe(false);expect(connect).toHaveBeenCalledTimes(1);
  await expect(open('topics=unknown')).rejects.toThrow();
 }finally{for(const ws of sockets)ws.terminate();await local?.close();if(hosted)await new Promise<void>(r=>hosted.close(()=>r()));}
});
it('shares a worker room with scoped delivery and live demand',()=>{
 let emit!:(p:SharedPacket)=>void;let demand!:()=>boolean;
 const open=vi.fn((_source,send,_key,_twitch,_lost,needs)=>{emit=send;demand=needs;return {dispose(){}};});
 const transport=createSharedBrowserTransport(open),source={platform:'twitch',channel:'garden'} as const;
 const a=vi.fn(),b=vi.fn();const one=transport.subscribe(source,a,undefined,undefined,undefined,false,['signals','moderation']);
 try{expect(demand()).toBe(false);const two=transport.subscribe(source,b);try{
 expect(demand()).toBe(true);const packet:SharedPacket={type:'event',value:{type:'badges',messageId:'x',badges:[]}};emit(packet);expect(a).not.toHaveBeenCalled();expect(b).toHaveBeenCalledWith(packet);expect(open).toHaveBeenCalledTimes(1);
 }finally{two.dispose();}expect(demand()).toBe(false);}finally{one.dispose();}
});

it('does not queue either viewer enrichment until requested, and stops admitting new jobs when demand leaves',async()=>{
 const {createLiveHub}=await import('../src/shared/live-hub');
 const {createTwitchBadgeCatalog}=await import('../src/shared/twitch-badges');
 let emit!:(e:ChatEvent)=>void;let wants=false;
 const portraits=vi.fn(async()=>null),cosmetics=vi.fn(async()=>null);
 const hub=createLiveHub({connect(options){emit=options.onEvent;return {close(){}};},emotes:async()=>({complete:true,emotes:{}})},()=>{},()=>createTwitchBadgeCatalog(async()=>[]),()=>({resolve:cosmetics}),undefined,undefined,undefined,portraits,()=>wants);
 try{
  hub.connect('garden');emit(message(1));await Promise.resolve();
  expect(portraits).not.toHaveBeenCalled();expect(cosmetics).not.toHaveBeenCalled();
  wants=true;emit(message(2));await vi.waitFor(()=>expect(portraits).toHaveBeenCalledOnce());expect(cosmetics).toHaveBeenCalledOnce();
  wants=false;emit(message(3));await Promise.resolve();expect(cosmetics).toHaveBeenCalledOnce();
 }finally{hub.close();}
});
