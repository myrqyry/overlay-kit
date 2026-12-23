/** Real loopback relay + existing normalized adapter, synthetic upstream only.
 * No provider connection, no normal config/OAuth files, no external fetch. */
import {createInterface} from 'node:readline';
import {join,resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {WebSocket} from 'ws';
import type {ChatEvent,ChatMessage,ChatPlatform} from '@myrqyry/chatbus';
import {createLiveServer} from '../../../server/http';
import type {LiveSource,ServerPacket} from '../../../src/shared/live-hub';
import {createNativeEventAdapter,type NativeSnapshot} from './event-adapter';
import {buildFixtureMessages} from './snapshot';
import {createTwitchBadgeCatalog} from '../../../src/shared/twitch-badges';

const work=resolve(process.argv[2]);
writeFileSync(join(work,'google-fonts.json'),JSON.stringify({fonts:[]}));
const originalFetch=globalThis.fetch;
globalThis.fetch=(input,init)=>{
 const url=new URL(input instanceof Request?input.url:String(input));
 if(url.protocol==='http:'&&url.hostname==='127.0.0.1')return originalFetch(input,init);
 return Promise.reject(new Error('External fetch disabled in loopback qualification'));
};
const callbacks=new Map<string,(e:ChatEvent)=>void>();
const source:LiveSource={
 connect(options){const key=options.platform+':'+options.channel;callbacks.set(key,options.onEvent);options.onStateChange?.('connected');return {close(){callbacks.delete(key);}};},
 emotes:async()=>({emotes:{},complete:true}),
};
const room='twitch:room',other='kick:room';
const ids=[
 [room+':same',other+':same',room+':c'],
 [room+':same',other+':same',room+':c',room+':d'],
 [room+':same',room+':c',room+':d'],
 [],[other+':same',room+':c'],[room+':c'],
];
const fixtures=buildFixtureMessages();
const policyTest=process.argv[4]==='--policy';
const mixedTest=process.argv[4]==='--mixed-artwork';
const artTest=process.argv[4]==='--artwork'||policyTest||mixedTest;
function event(key:keyof typeof fixtures,platform:ChatPlatform,id:string,userId:string):ChatEvent{
 const m=fixtures[key];
 const message:ChatMessage={
  id,platform,channelName:'room',timestamp:1,user:{platform,id:userId,username:m.user.name,displayName:m.user.name,color:m.user.color,
   badges:[{id:'moderator',provider:'custom',scope:'custom',name:'Moderator',images:[{url:mixedTest?'https://static-cdn.jtvnw.net/badges/v1/fixture/3':artTest?'https://static-cdn.jtvnw.net/badges/v1/fixture/1':'https://fixture.invalid/badge.svg'}]}]},
  text:m.parts.map(p=>p.type==='emote'?p.emote.code:p.text).join(' '),
  fragments:m.parts.map(p=>p.type==='emote'?{type:'emote',text:p.emote.code,emote:{id:p.emote.id,code:p.emote.code,url:mixedTest?"https://cdn.7tv.app/emote/fixture/4x.webp":artTest?"https://static-cdn.jtvnw.net/emoticons/v2/25/static/dark/1.0":p.emote.url,zeroWidth:false,provider:'custom',...(policyTest&&key==='a'?{content:{sexual:true},animated:false}:policyTest&&key==='b'?{animated:false}:{})},overlays:[],modifiers:[]}:{type:'text',text:p.text}),
 };
 return {type:'message',platform,channelName:'room',timestamp:1,origin:'test',message};
}
const a=event('a','twitch','same','shared'),b=event('b','kick','same','shared'),c=event('c','twitch','c','c'),d=event('d','twitch','d','d');
function emit(e:ChatEvent){const callback=callbacks.get(e.platform+':room');if(!callback)throw new Error('missing synthetic provider');callback(e);}
const moderate=(platform:'twitch'|'kick',type:ChatEvent['type'],data:object)=>emit({platform,channelName:'room',type,timestamp:2,origin:'test',data});
let latest:NativeSnapshot|undefined;
let floodSequence=0;
const adapter=createNativeEventAdapter([room,other],frame=>{latest=frame;});
let socket:WebSocket|undefined;
const makeServer=(port:number)=>createLiveServer({port,source,restore:false,root:work,configPath:join(work,'config.json'),profilePath:join(work,'profiles.json'),oauthFile:join(work,'oauth.json'),oauthFetch:globalThis.fetch,cosmetics:()=>({resolve:async()=>null}),badgeCatalog:()=>createTwitchBadgeCatalog(async()=>[])});
let server=await makeServer(0);
const serve=process.argv[3]==='--serve';
async function connect(platform:'twitch'|'kick',combine:boolean){
 const response=await fetch(server.address+'/api/live/connect',{method:'POST',headers:{Origin:server.address,'Content-Type':'application/json'},body:JSON.stringify({channel:'room',platform,combine})});
 if(!response.ok)throw new Error('connect failed '+response.status);
}
async function closeSocket(){
 if(!socket)return;
 const old=socket;socket=undefined;
 await new Promise<void>(resolve=>{old.once('close',resolve);old.terminate();});
}
async function openSocket(){
 const stream=adapter.open();
 const current=new WebSocket(server.address.replace('http:','ws:')+'/live',{origin:server.address});
 socket=current;
 current.on('message',raw=>{
  if(socket!==current)return;
  const packet=JSON.parse(String(raw)) as ServerPacket;
  if(packet.type==='event')stream(packet.event);
 });
 await new Promise<void>((resolve,reject)=>{current.once('open',resolve);current.once('error',reject);});
}
async function waitFrame(stage:number){
 const expected=JSON.stringify(ids[stage]);
 const until=Date.now()+5000;
 while(Date.now()<until){
  if(latest&&JSON.stringify(latest.ids)===expected)return latest;
  await new Promise(r=>setTimeout(r,10));
 }
 throw new Error('relay snapshot did not settle: '+JSON.stringify(latest?.ids)+' expected '+expected);
}
try{
 await connect('twitch',false);await connect('kick',true);
 if(serve){
  const port=Number(new URL(server.address).port);process.stdout.write(JSON.stringify({port})+'\n');
  for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
   const {step}=JSON.parse(line) as {step:string};
   switch(step){
    case 'seed':emit(a);emit(b);emit(c);break;
    case 'add':emit(d);break;
    case 'flood':for(let i=0;i<100;i++){emit(event(i%2?'a':'d',i%2?'twitch':'kick','burst-'+(++floodSequence),'burst'));}break;
    case 'soak':
      for(let i=0;i<600;i++){
        emit(event(i%2?'a':'d',i%2?'twitch':'kick','soak-'+(++floodSequence),'soak'));
        await new Promise(r=>setTimeout(r,20));
      }
      emit(a);emit(b);emit(c);emit(d);
      break;
    case 'paced':
      for(let i=0;i<1500;i++){
        emit(event(i%2?'a':'d',i%2?'twitch':'kick','paced-'+(++floodSequence),'paced'));
        await new Promise(r=>setTimeout(r,10));
      }
      emit(a);emit(b);emit(c);emit(d);
      break;
    case 'delete':moderate('kick','message-delete',{messageId:'same'});break;
    case 'delete-a':moderate('twitch','message-delete',{messageId:'same'});break;
    case 'clear':moderate('twitch','system',{kind:'chat-clear'});moderate('kick','system',{kind:'chat-clear'});break;
    case 'stop':await server.close();break;
    case 'restart':server=await makeServer(port);await connect('twitch',false);await connect('kick',true);emit(b);emit(c);break;
    default:throw Error('unknown step');
   }
   process.stdout.write(JSON.stringify({step})+'\n');
  }
 }else {

 for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  const {stage}=JSON.parse(line) as {stage:number};
  switch(stage){
   case 0:
    // Real server replay: emit before the socket exists, then open a fresh epoch.
    await closeSocket();emit(a);emit(b);emit(c);await openSocket();break;
   case 1:emit(d);break;
   case 2:moderate('kick','message-delete',{messageId:'same'});break;
   case 3:moderate('twitch','system',{kind:'chat-clear'});moderate('kick','system',{kind:'chat-clear'});break;
   case 4:moderate('twitch','system',{kind:'chat-clear-user',targetUserId:'shared'});break;
   case 5:moderate('kick','system',{kind:'chat-clear'});break;
   default:throw new Error('unknown stage');
  }
  const frame=await waitFrame(stage);
  process.stdout.write(JSON.stringify(frame)+'\n');
 }
 }
}finally{
 await closeSocket();adapter.dispose();await server.close();globalThis.fetch=originalFetch;
}
