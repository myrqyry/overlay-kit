import {describe,it,expect,vi} from 'vitest';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {createPinnedMessageWidget} from '../src/pinned-message';
import {createBroadcastStateCache} from '../server/broadcast-state';
const signal=(pin:NonNullable<SocialSignalV1['pin']>,time=1000):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'kick',channelName:'garden',channelId:'20',origin:'live'},event:{type:pin.phase==='set'?'message-pin':'message-unpin',occurredAtMs:time,receivedAtMs:time},pin});
const set=(id='m1',time=1000)=>signal({phase:'set',messageId:id,text:'<b>Important</b>',username:'fox',expiresAtMs:time+5000},time);
describe('pinned message lifecycle',()=>{
 it('retains only current live pin, rejects stale removals, expires and purges removed sources',()=>{
  let now=1000;const cache=createBroadcastStateCache(()=>now);
  cache.retainSources(new Set(['kick:garden']));
  cache.receive(set());expect(cache.snapshot()[0]?.pin?.messageId).toBe('m1');
  cache.receive(set('m2',2000));cache.receive(signal({phase:'remove',messageId:'m1'},3000));
  expect(cache.snapshot()[0]?.pin?.messageId).toBe('m2');
  cache.receive(signal({phase:'remove'},4000));cache.receive(set('m1',1000));
  expect(cache.snapshot()).toEqual([]);
  cache.receive(set('m3',5000));now=10001;expect(cache.snapshot()).toEqual([]);
  cache.receive(set('m4',11000));cache.retainSources(new Set());expect(cache.snapshot()).toEqual([]);
 });
 it('renders safe text, keeps one card, removes on matching unpin/expiry, no timer leak',()=>{
  vi.useFakeTimers();vi.setSystemTime(1000);
  const root=document.createElement('div'),w=createPinnedMessageWidget(root,{enabled:true});
  try{
   w.receive(set());expect(root.querySelector('.overlay-pin-text')?.textContent).toBe('<b>Important</b>');
   expect(root.querySelector('b')).toBeNull();
   w.receive(set('m2',2000));expect(root.querySelectorAll('.overlay-pin-card')).toHaveLength(1);
   w.receive(signal({phase:'remove',messageId:'m1'},3000));expect(root.querySelector('.overlay-pin-card')).not.toBeNull();
   w.receive(signal({phase:'remove',messageId:'m2'},4000));expect(root.querySelector('.overlay-pin-card')).toBeNull();
   w.receive(set('m3',5000));vi.setSystemTime(5000);vi.advanceTimersByTime(10000);expect(root.querySelector('.overlay-pin-card')).toBeNull();
  }finally{w.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
 });
});
