import {describe,it,expect} from 'vitest';
import {createKickCoordinatedSource} from '../server/kick-coordinated-source';
import type {LiveSource} from '../src/shared/live-hub';
import {normalizeKickEvent,normalizeKickOfficialEvent,type ChatEvent} from '@myrqyry/chatbus';
const binding={channelName:'garden',broadcasterId:'1',nativeChannelId:'20'};
const nativeGift=()=>normalizeKickEvent({type:'GiftedSubscriptions',data:{gifter_username:'fox',gifted_usernames:['a','b']}},{channelName:'garden',channelId:'20'})!;
const hookGift=()=>normalizeKickOfficialEvent('channel.subscription.gifts',{broadcaster:{user_id:1,channel_slug:'garden'},gifter:{user_id:2,username:'fox'},giftees:[{user_id:3},{user_id:4}]},{id:'fixture',timestamp:Date.now(),broadcasterId:'1'})!;
describe('opt-in coordinated Kick source',()=>{
 it('routes the official owner through the same source, preserves other channels and stops after close',()=>{
  const inputs=new Map<string,Parameters<LiveSource['connect']>[0]>();
  const base:LiveSource={connect(input){inputs.set(input.channel,input);input.onStateChange?.('connected');return {close(){}};},emotes:async()=>({complete:true,emotes:{}})};
  const coordinator=createKickCoordinatedSource(base,[binding]);
  const events:ChatEvent[]=[];
  const connection=coordinator.source.connect({platform:'kick',channel:'garden',getEmotes:()=>({}),onEvent:e=>events.push(e)});
  inputs.get('garden')!.onEvent(nativeGift());expect(events).toHaveLength(1);
  expect(coordinator.receiveOfficial(hookGift())).toBe(false);
  coordinator.setOfficialCoverage('garden',['channel.subscription.gifts']);
  inputs.get('garden')!.onEvent(nativeGift());expect(events).toHaveLength(1);
  expect(coordinator.receiveOfficial(hookGift())).toBe(true);
  expect(events[1]?.channelId).toBe('20');
  expect(coordinator.receiveOfficial({...hookGift(),channelName:'other'})).toBe(false);
  const other=coordinator.source.connect({platform:'kick',channel:'other',getEmotes:()=>({}),onEvent:e=>events.push(e)});
  inputs.get('other')!.onEvent({...nativeGift(),channelName:'other',channelId:'30'});
  expect(events).toHaveLength(3);
  connection.close();expect(coordinator.receiveOfficial(hookGift())).toBe(false);
  inputs.get('garden')!.onEvent(nativeGift());expect(events).toHaveLength(3);
  other.close();
 });
});

it('binds and unbinds an already-connected native channel without reconnecting',()=>{
 let input!:Parameters<LiveSource['connect']>[0],connections=0;
 const base:LiveSource={connect(opts){connections++;input=opts;opts.onStateChange?.('connected');return {close(){}};},emotes:async()=>({complete:true,emotes:{}})};
 const coordinator=createKickCoordinatedSource(base,[]);
 const events:ChatEvent[]=[];
 const c=coordinator.source.connect({platform:'kick',channel:'garden',getEmotes:()=>({}),onEvent:e=>events.push(e)});
 input.onEvent(nativeGift());expect(events).toHaveLength(1);
 coordinator.setAccountBinding(binding);
 coordinator.setOfficialCoverage('garden',['channel.subscription.gifts']);
 input.onEvent(nativeGift());expect(events).toHaveLength(1);
 expect(coordinator.receiveOfficial(hookGift())).toBe(true);
 coordinator.setAccountBinding(undefined);
 expect(coordinator.receiveOfficial(hookGift())).toBe(false);
 input.onEvent(nativeGift());expect(events).toHaveLength(3);
 expect(connections).toBe(1);c.close();
});
