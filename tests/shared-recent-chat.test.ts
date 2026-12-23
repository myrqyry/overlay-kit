import {describe,it,expect,vi,afterEach} from 'vitest';
import {createSharedBrowserTransport,type SharedPacket} from '../src/shared-browser-transport';
import type {OverlayLiveEvent} from '../src/live';
import {createLiveReplayBuffer} from '../src/shared/live-replay';
const source={platform:'twitch',channel:'garden'} as const;
const message=(id:string,user='viewer'):OverlayLiveEvent=>({type:'message',message:{id,sourceId:'twitch:garden',platform:'twitch',timestamp:Date.now(),user:{id:user,username:user,name:user,badges:[]},parts:[{type:'text',text:'!hype'}]}});
function setup(){
 let emit!:(p:SharedPacket)=>void;
 const transport=createSharedBrowserTransport((_source,send)=>{
  emit=send;send({type:'status',value:{...source,state:'connected',emotes:'ready',badges:'ready',error:null}});
  return {dispose(){}};
 });
 return {transport,push:(value:OverlayLiveEvent)=>emit({type:'event',value}),state:(state:'connected'|'reconnecting')=>emit({type:'status',value:{...source,state,emotes:'ready',badges:'ready',error:null}})};
}
const messages=(received:SharedPacket[])=>received.flatMap(p=>p.type==='event'&&p.value.type==='message'?[p.value]:[]);
afterEach(()=>vi.useRealTimers());
describe('opt-in shared recent chat',()=>{
 it('retains nothing by default and replays only to explicitly opted-in anonymous subscribers',()=>{
  vi.useFakeTimers();const {transport,push}=setup();
  const normal=transport.subscribe(source,()=>{});
  push(message('before'));
  const a:SharedPacket[]=[],b:SharedPacket[]=[],c:SharedPacket[]=[];
  const opt=transport.subscribe(source,p=>a.push(p),undefined,undefined,undefined,true);
  expect(messages(a)).toEqual([]);
  push(message('kept'));
  const other=transport.subscribe(source,p=>b.push(p));
  const late=transport.subscribe(source,p=>c.push(p),undefined,undefined,undefined,true);
  expect(messages(b)).toEqual([]);
  expect(messages(c)).toEqual([{...message('kept'),replay:true}]);
  expect(messages(a)).toEqual([message('kept')]);
  opt.dispose();late.dispose();push(message('after'));
  const final:SharedPacket[]=[];
  const next=transport.subscribe(source,p=>final.push(p),undefined,undefined,undefined,true);
  expect(messages(final)).toEqual([]);
  next.dispose();normal.dispose();other.dispose();expect(vi.getTimerCount()).toBe(0);
 });
 it('bounds age and count, preserves identity patches and honors moderation',()=>{
  vi.useFakeTimers();const {transport,push}=setup();
  const first=transport.subscribe(source,()=>{},undefined,undefined,undefined,true);
  for(let i=0;i<25;i++)push(message('m'+i,i===23?'gone':'viewer'));
  push({type:'delete',messageId:'m5'});
  push({type:'user-clear',userId:'gone'});
  push({type:'badges',messageId:'m24',badges:[{name:'new',url:'/badge.png'}]});
  const got:SharedPacket[]=[];
  const late=transport.subscribe(source,p=>got.push(p),undefined,undefined,undefined,true);
  expect(messages(got).map(p=>p.message.id)).toEqual(Array.from({length:17},(_,i)=>'m'+(i+6)).concat('m24'));
  expect(messages(got).at(-1)?.message.user.badges).toEqual([{name:'new',url:'/badge.png'}]);
  vi.advanceTimersByTime(60_001);
  const aged:SharedPacket[]=[];
  const third=transport.subscribe(source,p=>aged.push(p),undefined,undefined,undefined,true);
  expect(messages(aged)).toEqual([]);
  first.dispose();late.dispose();third.dispose();expect(vi.getTimerCount()).toBe(0);
 });
 it('clears on transport interruption and never buffers during it',()=>{
  vi.useFakeTimers();const {transport,push,state}=setup();
  const first=transport.subscribe(source,()=>{},undefined,undefined,undefined,true);
  push(message('before'));state('reconnecting');push(message('gap'));state('connected');
  const got:SharedPacket[]=[];
  const late=transport.subscribe(source,p=>got.push(p),undefined,undefined,undefined,true);
  expect(messages(got)).toEqual([]);
  push(message('new'));push({type:'clear',sourceId:'twitch:garden'});
  const afterClear:SharedPacket[]=[];
  const third=transport.subscribe(source,p=>afterClear.push(p),undefined,undefined,undefined,true);
  expect(messages(got).map(p=>p.message.id)).toEqual(['new']);
  expect(messages(afterClear)).toEqual([]);
  first.dispose();late.dispose();third.dispose();
 });
 it('expires the buffer by first receipt rather than by later badge patches',()=>{
  vi.useFakeTimers();const buffer=createLiveReplayBuffer(20,60_000);
  buffer.apply(message('m'));vi.advanceTimersByTime(59_000);
  buffer.apply({type:'badges',messageId:'m',badges:[]});
  expect(buffer.snapshot()).toHaveLength(1);
  vi.advanceTimersByTime(1000);expect(buffer.snapshot()).toEqual([]);
 });
 it('never retains history on a credentialed worker session',()=>{
  vi.useFakeTimers();const {transport,push}=setup();
  const key={clientId:'client',accessToken:'fixture',fingerprint:'a'.repeat(64)};
  const first=transport.subscribe(source,()=>{},undefined,key,undefined,true);
  push(message('m'));const got:SharedPacket[]=[];
  const second=transport.subscribe(source,p=>got.push(p),undefined,key,undefined,true);
  expect(messages(got)).toEqual([]);
  first.dispose();second.dispose();expect(vi.getTimerCount()).toBe(0);
 });
});
