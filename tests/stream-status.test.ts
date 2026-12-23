import {describe,it,expect,vi} from 'vitest';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {createStreamStatusWidget} from '../src/stream-status';
import {createBroadcastStateCache} from '../src/shared/broadcast-state';
import {createTriggerDirector} from '../src/overlay-triggers';
const stream=(live:boolean,time=1000,id='101',origin:'live'|'replay'='live'):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'kick',channelName:'garden',channelId:'20',origin},event:{type:live?'stream-online':'stream-offline',occurredAtMs:time,receivedAtMs:time},stream:{live,id,...(live?{title:'Night stream'}:{})}});
describe('stream status',()=>{
 it('retains only last reported state for late join and rejects older or unrelated stops',()=>{
  const c=createBroadcastStateCache(()=>5000);c.retainSources(new Set(['kick:garden']));
  c.receive(stream(true,1000));c.receive(stream(true,2000,'102'));c.receive(stream(false,3000,'101'));
  expect(c.snapshot()[0]?.stream).toMatchObject({id:'102',live:true});
  c.receive(stream(false,4000,'102'));c.receive(stream(true,1000));
  expect(c.snapshot()[0]?.stream?.live).toBe(false);
  expect(c.snapshot()[0]?.source.origin).toBe('replay');
  c.retainSources(new Set());expect(c.snapshot()).toEqual([]);
 });
 it('updates the same card and clears source state without timers',()=>{
  const root=document.createElement('div'),w=createStreamStatusWidget(root,{enabled:true});
  try{
   w.receive(stream(true));const card=root.querySelector('.overlay-stream-card');
   expect(card?.textContent).toContain('Live');expect(card?.textContent).toContain('Night stream');
   w.receive(stream(false,2000));expect(root.querySelector('.overlay-stream-card')).toBe(card);
   expect(card?.textContent).toContain('Offline');expect(card?.textContent).not.toContain('Night stream');
   w.removeSource('kick:garden');expect(root.querySelector('.overlay-stream-card')).toBeNull();
  }finally{w.dispose();}
 });
 it('allows opt-in stream effects but never fires from replayed state',()=>{
  const change=vi.fn(),d=createTriggerDirector('chat','stream-online -> pulse 5s\nstream-offline -> glitch 5s',{onChange:change});
  try{
   expect(d.receiveSignal(stream(true,1000,'101','replay'))).toBe(false);
   expect(d.receiveSignal(stream(true))).toBe(true);expect(d.active()?.effect).toBe('pulse');
   expect(d.receiveSignal(stream(false,2000))).toBe(true);expect(d.active()?.effect).toBe('glitch');
  }finally{d.dispose();}
 });
});
