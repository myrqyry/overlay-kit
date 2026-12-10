import {afterEach,describe,expect,it,vi} from 'vitest';
import {discoverChatterino,discoverChatterinoCatalog,connectDiscoveredSource,readPortableGrants} from '../src/native-source-discovery';
const source={platform:'twitch' as const,channel:'room'};
const endpoint='http://127.0.0.1:5220/events?token='+'a'.repeat(64);
const response={service:'chatterino7-v1',version:1,channel:'twitch:room',endpoint,transport:'sse',readOnly:true};
afterEach(()=>vi.useRealTimers());
describe('native discovery',()=>{
 it('detects a native service without opening a chat connection and validates its shared channel catalog',async()=>{
  const value={service:'chatterino7-v1',version:1,transport:'sse',readOnly:true,channels:['twitch:room','kick:other'],catalogEnabled:true};
  const fetcher=vi.fn(async()=>Response.json(value));
  expect(await discoverChatterinoCatalog(fetcher)).toEqual({channels:[source,{platform:'kick',channel:'other'}],catalogEnabled:true});
  expect(fetcher).toHaveBeenCalledWith('http://127.0.0.1:5220/discover',expect.objectContaining({credentials:'omit',redirect:'error'}));
  expect(await discoverChatterinoCatalog(async()=>Response.json({...value,channels:['twitch:room','twitch:room']}))).toBeNull();
  expect(await discoverChatterinoCatalog(async()=>Response.json({...value,channels:['youtube:room']}))).toBeNull();
  expect(await discoverChatterinoCatalog(async()=>Response.json({...value,catalogEnabled:false,channels:[]}))).toEqual({channels:[],catalogEnabled:false});
  expect(await discoverChatterinoCatalog(async()=>Response.json({...value,catalogEnabled:false}))).toBeNull();
  expect(await discoverChatterinoCatalog(async()=>new Response(null,{status:403}))).toBeNull();
 });
 it('checks the selected channel and rejects untrusted endpoint or scope',async()=>{
  const fetcher=vi.fn(async()=>Response.json(response));
  expect(await discoverChatterino(source,false,fetcher)).toBe(endpoint);
  expect(fetcher).toHaveBeenCalledWith('http://127.0.0.1:5220/discover?channel=twitch%3Aroom',expect.objectContaining({credentials:'omit',redirect:'error',cache:'no-store'}));
  expect(await discoverChatterino(source,false,async()=>Response.json({...response,channel:'twitch:other'}))).toBeNull();
  expect(await discoverChatterino(source,false,async()=>Response.json({...response,endpoint:endpoint.replace('5220','5221')}))).toBeNull();
  expect(await discoverChatterino({platform:'youtube',channel:'abc'},false,fetcher)).toBeNull();
  expect(await discoverChatterino(source,false,async()=>new Response(null,{status:403}))).toBeNull();
 });
 it('preserves YouTube video case and discovers native handles and TikTok rooms',async()=>{
  const yt={platform:'youtube' as const,channel:'AbcdEF12_34'};
  const fetcher=vi.fn(async()=>Response.json({...response,channel:'youtube:AbcdEF12_34'}));
  expect(await discoverChatterino(yt,false,fetcher)).toBe(endpoint);
  expect(fetcher).toHaveBeenCalledWith('http://127.0.0.1:5220/discover?channel=youtube%3AAbcdEF12_34',expect.anything());
  expect(await discoverChatterino({...yt,channel:'abcdef12_34'},false,fetcher)).toBeNull();
  expect(await discoverChatterinoCatalog(async()=>Response.json({service:'chatterino7-v1',version:1,transport:'sse',readOnly:true,catalogEnabled:true,channels:[],publicChannels:['youtube:@creator','youtube:AbcdEF12_34','tiktok:room.name']}))).toEqual({catalogEnabled:true,channels:[{platform:'youtube',channel:'@creator'},yt,{platform:'tiktok',channel:'room.name'}]});
 });
 it('never starts direct chat while native is connected, and closes native before fallback',async()=>{
  vi.useFakeTimers();
  const status=vi.fn(),closed=vi.fn(),direct=vi.fn(()=>({dispose:vi.fn()}));
  let report:Parameters<Parameters<typeof connectDiscoveredSource>[2]>[1];
  const h=connectDiscoveredSource(source,async()=>endpoint,(_url,cb)=>{report=cb;return {dispose:closed};},direct,status);
  await vi.advanceTimersByTimeAsync(0);
  report!({state:'connected',channel:'room',emotes:'idle',badges:'idle',error:null});
  await vi.advanceTimersByTimeAsync(10000);expect(direct).not.toHaveBeenCalled();
  report!({state:'reconnecting',channel:'room',emotes:'idle',badges:'idle',error:null});
  await vi.advanceTimersByTimeAsync(5000);
  expect(closed).toHaveBeenCalledOnce();expect(direct).toHaveBeenCalledOnce();
  expect(closed.mock.invocationCallOrder[0]).toBeLessThan(direct.mock.invocationCallOrder[0]!);
  h.dispose();
 });
 it('falls back only in auto mode, and does not open a disposed async result',async()=>{
  const native=vi.fn(()=>({dispose:vi.fn()})),direct=vi.fn(()=>({dispose:vi.fn()}));
  const h=connectDiscoveredSource(source,async()=>null,native,direct,vi.fn(),'chatterino');
  await Promise.resolve();expect(direct).not.toHaveBeenCalled();h.dispose();
  const a=connectDiscoveredSource(source,async()=>null,native,direct,vi.fn());
  await Promise.resolve();expect(direct).toHaveBeenCalledOnce();a.dispose();
  let resolve!:(v:string)=>void;
  const b=connectDiscoveredSource(source,()=>new Promise(r=>{resolve=r;}),native,direct);
  b.dispose();resolve(endpoint);await Promise.resolve();expect(native).not.toHaveBeenCalled();
 });
 it('only reads explicit portable grants for the selected source',()=>{
  const q=new URLSearchParams();q.append('nativeLocal',JSON.stringify({channel:'twitch:room',endpoint}));
  expect(readPortableGrants(q,source)).toBe(endpoint);
  expect(readPortableGrants(q,{platform:'twitch',channel:'other'})).toBeNull();
  q.append('nativeLocal',JSON.stringify({channel:'twitch:room',endpoint}));
  expect(readPortableGrants(q,source)).toBeNull();
 });
});
