import {describe,it,expect} from 'vitest';
import {widgetRetention,broadcastMembership,broadcastSourceRef,sourceConnectionState} from '../src/broadcast-state-policy';
import {createBroadcastStateCache} from '../src/shared/broadcast-state';
import type {WireLiveSourceStatus} from '../src/live-client';
import type {SocialSignalV1} from '@myrqyry/chatbus';
const status=(platform:WireLiveSourceStatus['platform'],channel:string|null,state:WireLiveSourceStatus['state']):WireLiveSourceStatus=>({platform,channel,state,emotes:'idle',badges:'idle',error:null});
const yt='jfKfPfyJRdk',other='jfkfpfyjrdk';
describe('shared broadcast-state transition policy',()=>{
 it('retains rehydratable Twitch widgets on reconnect but only confirmed stream state for Kick and YouTube',()=>{
  for(const platform of ['twitch','kick','youtube','tiktok'] as const){
   expect(widgetRetention(platform,'connected')).toBe('all');
   for(const state of ['connecting','reconnecting'] as const)expect(widgetRetention(platform,state)).toBe(platform==='kick'||platform==='youtube'?'stream':'all');
   for(const state of ['idle','disconnected','error'] as const)expect(widgetRetention(platform,state)).toBe('none');
  }
 });
 it('builds scoped membership for relay snapshots without folding case-sensitive video IDs',()=>{
  const membership=broadcastMembership([status('twitch','Garden','reconnecting'),status('kick','Garden','connecting'),status('youtube',yt,'connected'),status('youtube',other,'reconnecting'),status('twitch','ended','error'),status(null,null,'idle')]);
  expect(membership.active).toEqual(new Set(['twitch:garden','kick:garden','youtube:'+yt,'youtube:'+other]));
  expect(membership.widgets).toEqual(new Set(['twitch:garden','youtube:'+yt]));
  expect(membership.twitchChannels).toEqual(new Set(['garden']));
  expect(broadcastSourceRef('youtube',yt)?.key).toBe('youtube:'+yt);
  expect(broadcastSourceRef('kick','Garden')?.key).toBe('kick:garden');
  expect(broadcastSourceRef(null,null)).toBeUndefined();
 });
 it('selects room-specific status over the aggregate transport status',()=>{
  const aggregate={...status('twitch','garden','connecting'),sources:[status('youtube',yt,'connected'),status('youtube',other,'reconnecting')]};
  expect(sourceConnectionState({platform:'youtube',channel:yt},aggregate)).toBe('connected');
  expect(sourceConnectionState({platform:'youtube',channel:other},aggregate)).toBe('reconnecting');
 });
 it('clears only the explicitly reset case-sensitive video in the shared cache',()=>{
  const cache=createBroadcastStateCache(()=>1000);
  cache.retainSources(new Set(['youtube:'+yt,'youtube:'+other]));
  const poll=(channel:string):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'youtube',channelName:channel,origin:'live'},event:{type:'poll',occurredAtMs:1000,receivedAtMs:1000},engagement:{kind:'poll',id:channel,phase:'progress'}});
  cache.receive(poll(yt));cache.receive(poll(other));expect(cache.snapshot()).toHaveLength(2);
  cache.receive({...poll(yt),event:{type:'broadcast-state-reset',occurredAtMs:1001,receivedAtMs:1001},engagement:undefined});
  expect(cache.snapshot().map(s=>s.source.channelName)).toEqual([other]);
 });
});
