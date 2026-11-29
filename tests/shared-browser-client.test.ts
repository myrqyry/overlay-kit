import {describe,it,expect,vi,afterEach} from 'vitest';
import {connectSharedBrowserClient} from '../src/shared-browser-client';
import {YOUTUBE_KEY_STORAGE} from '../src/youtube-browser-key';
afterEach(()=>{vi.useRealTimers();localStorage.clear();});
function setup(youtubeApiKey?:string,twitch?:import('../src/shared-browser-client').TwitchPortAuthorization){
 vi.useFakeTimers();
 const port={postMessage:vi.fn(),close:vi.fn(),start:vi.fn(),onmessage:null as ((e:MessageEvent<unknown>)=>void)|null,onmessageerror:null as (()=>void)|null};
 const worker={port,onerror:null as (()=>void)|null};
 const dispose=vi.fn(),fallback=vi.fn(()=>({dispose})),receive=vi.fn();
 const source=youtubeApiKey?{platform:'youtube' as const,channel:'jfKfPfyJRdk'}:{platform:'twitch' as const,channel:'example'};
 const handle=connectSharedBrowserClient(source,receive,()=>worker,fallback,youtubeApiKey,twitch);
 return {port,worker,dispose,fallback,receive,handle};
}
describe('worker client fallback',()=>{
 it('receives packets after handshake and explicitly unsubscribes',()=>{
  const {port,receive,fallback,handle}=setup();
  port.onmessage?.(new MessageEvent('message',{data:{type:'ready'}}));
  const packet={type:'event',value:{type:'clear'}};
  port.onmessage?.(new MessageEvent('message',{data:{type:'packet',packet}}));
  expect(receive).toHaveBeenCalledWith(packet);expect(fallback).not.toHaveBeenCalled();
  handle.dispose();
  expect(port.postMessage).toHaveBeenLastCalledWith({type:'dispose'});
  expect(port.close).toHaveBeenCalledOnce();expect(vi.getTimerCount()).toBe(0);
 });
 it('sends a key only on the private subscription and revokes on a key change instead of renewing it',()=>{
  const key='AIza'+'A'.repeat(35);localStorage.setItem(YOUTUBE_KEY_STORAGE,key);
  const {port,handle}=setup(key);
  expect(port.postMessage).toHaveBeenCalledExactlyOnceWith({type:'subscribe',source:{platform:'youtube',channel:'jfKfPfyJRdk'},youtubeApiKey:key});
  port.onmessage?.(new MessageEvent('message',{data:{type:'ready'}}));
  localStorage.removeItem(YOUTUBE_KEY_STORAGE);
  handle.dispose();
  expect(port.postMessage).toHaveBeenLastCalledWith({type:'revoke'});
  // jsdom queues storage events on a zero-delay timer, distinct from the heartbeat.
  vi.advanceTimersByTime(0);
  expect(vi.getTimerCount()).toBe(0);
 });
 it('does not start another reader when the worker revokes the old key',()=>{
  const key='AIza'+'A'.repeat(35);localStorage.setItem(YOUTUBE_KEY_STORAGE,key);
  const {port,handle,receive,fallback}=setup(key);
  port.onmessage?.(new MessageEvent('message',{data:{type:'ready'}}));
  port.onmessage?.(new MessageEvent('message',{data:{type:'revoked'}}));
  expect(fallback).not.toHaveBeenCalled();expect(receive).toHaveBeenCalledWith(expect.objectContaining({type:'status',value:expect.objectContaining({state:'error'})}));
  handle.dispose();expect(vi.getTimerCount()).toBe(0);
 });
 it('falls back once on missing worker handshake, and ignores stale packets',()=>{
  const {port,worker,receive,fallback,dispose,handle}=setup();
  const old=port.onmessage,oldError=worker.onerror;
  vi.advanceTimersByTime(15_000);
  expect(fallback).toHaveBeenCalledOnce();expect(port.close).toHaveBeenCalledOnce();
  old?.(new MessageEvent('message',{data:{type:'packet',packet:{type:'event',value:{type:'clear'}}}}));oldError?.();
  expect(receive).not.toHaveBeenCalled();expect(fallback).toHaveBeenCalledOnce();
  handle.dispose();expect(dispose).toHaveBeenCalledOnce();expect(vi.getTimerCount()).toBe(0);
 });
 it('falls back after worker expiry and never renews after disposal',()=>{
  const {port,receive,fallback,handle}=setup();
  port.onmessage?.(new MessageEvent('message',{data:{type:'ready'}}));
  vi.advanceTimersByTime(60_000);
  expect(port.postMessage).toHaveBeenLastCalledWith({type:'renew'});
  port.onmessage?.(new MessageEvent('message',{data:{type:'expired'}}));
  expect(fallback).toHaveBeenCalledOnce();
  expect(receive).toHaveBeenCalledWith(expect.objectContaining({type:'status',value:expect.objectContaining({state:'reconnecting'})}));
  handle.dispose();expect(vi.getTimerCount()).toBe(0);
 });
});

it('sends explicit Twitch authorization only over its worker port and never falls back to a second authenticated socket',()=>{
 let current=true;const onRevoked=vi.fn(),auth={clientId:'public-client',accessToken:'synthetic-token',isCurrent:()=>current,onRevoked};
 const {port,receive,fallback,handle}=setup(undefined,auth);
 expect(port.postMessage).toHaveBeenCalledExactlyOnceWith({type:'subscribe',source:{platform:'twitch',channel:'example'},twitchAuthorization:{clientId:auth.clientId,accessToken:auth.accessToken}});
 port.onmessage?.(new MessageEvent('message',{data:{type:'ready'}}));
 port.onmessage?.(new MessageEvent('message',{data:{type:'revoked'}}));
 expect(onRevoked).toHaveBeenCalledOnce();expect(fallback).not.toHaveBeenCalled();
 expect(receive).toHaveBeenCalledWith(expect.objectContaining({type:'status',value:expect.objectContaining({state:'error',error:'Twitch authorization ended.'})}));
 handle.dispose();
});
it('revokes a stale authenticated port when its account disappears',()=>{
 let current=true;const {port,handle}=setup(undefined,{clientId:'public-client',accessToken:'synthetic-token',isCurrent:()=>current,onRevoked:vi.fn()});
 port.onmessage?.(new MessageEvent('message',{data:{type:'ready'}}));current=false;handle.dispose();
 expect(port.postMessage).toHaveBeenLastCalledWith({type:'revoke'});expect(vi.getTimerCount()).toBe(0);
});
