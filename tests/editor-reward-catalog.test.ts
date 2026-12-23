import {describe,it,expect,vi} from 'vitest';
import {createEditorRewardCatalog} from '../src/editor-reward-catalog';
import {normalizeKickEvent,toSocialSignal} from '@myrqyry/chatbus';
const source={platform:'kick' as const,channel:'garden'};
const reward=(id='Reward-AbC',title='Thunder',time=1000)=>toSocialSignal(normalizeKickEvent({type:'RewardRedeemed',data:{reward_id:id,reward_title:title,user_id:7,channel_id:20,username:'fox',user_input:'private input'}},{channelName:'garden',channelId:'20',now:()=>time})!);
describe('editor reward discovery',()=>{
 it('learns from the direct native stream without accessing a relay or retaining private input',async()=>{
  const fetcher=vi.fn<typeof fetch>();const c=createEditorRewardCatalog(fetcher);
  c.open(source);c.receive(source,reward());
  expect(await c.load('browser')).toEqual([{channel:'garden',platform:'kick',observed:true,id:'Reward-AbC',title:'Thunder'}]);
  expect(fetcher).not.toHaveBeenCalled();
  c.receive(source,reward('Reward-AbC','Renamed',2000));
  c.receive(source,reward('Reward-AbC','Old',1000));
  const test=reward('test');test.source.origin='test';c.receive(source,test);
  const replay=reward('replay');replay.source.origin='replay';c.receive(source,replay);
  c.receive(source,{...reward('foreign'),source:{...reward().source,channelName:'other'}});
  expect(await c.load('hosted')).toEqual([{channel:'garden',platform:'kick',observed:true,id:'Reward-AbC',title:'Renamed'}]);
  c.remove(source);c.receive(source,reward());expect(await c.load('browser')).toEqual([]);
  c.open(source);expect(await c.load('browser')).toEqual([]);
 });
 it('preserves authenticated local relay catalog and never queries it in preview mode',async()=>{
  const fetcher=vi.fn<typeof fetch>().mockResolvedValue(Response.json({rewards:[{channel:'garden',id:'Song-123',title:'Song',cost:500,enabled:true}]}));
  const c=createEditorRewardCatalog(fetcher);
  expect(await c.load('preview')).toEqual([]);expect(fetcher).not.toHaveBeenCalled();
  expect(await c.load('local')).toEqual([{channel:'garden',id:'Song-123',title:'Song',cost:500,enabled:true}]);
  expect(fetcher).toHaveBeenCalledWith('/api/live/rewards',{cache:'no-store',credentials:'same-origin'});
 });
});

it('retains only current per-source widget state for a late preview, not reward alerts or test events',()=>{
 const now=Date.now(),c=createEditorRewardCatalog();
 c.open(source);c.open({platform:'kick',channel:'other'});
 const base={...reward(),source:{...reward().source,origin:'live' as const},event:{...reward().event,occurredAtMs:now,receivedAtMs:now}};
 const poll={...base,event:{...base.event,type:'poll' as const},reward:undefined,engagement:{kind:'poll' as const,phase:'progress' as const,id:'p1',title:'Choose',expiresAtMs:now+30000}};
 c.receive(source,poll);
 c.receive(source,{...base,event:{...base.event,type:'message-pin'},reward:undefined,pin:{phase:'set',messageId:'m1',username:'fox',text:'Pinned',expiresAtMs:now+30000}});
 c.receive(source,{...base,event:{...base.event,type:'stream-online'},reward:undefined,stream:{live:true,id:'101',title:'Night stream'}});
 c.receive(source,reward());
 c.receive(source,{...poll,source:{...poll.source,origin:'test'},engagement:{...poll.engagement,id:'fake'}});
 c.receive(source,{...poll,source:{...poll.source,channelName:'other'},engagement:{...poll.engagement,id:'foreign'}});
 const snapshot=c.snapshot(source);
 expect(snapshot.map(s=>s.event.type).sort()).toEqual(['message-pin','poll','stream-online']);
 expect(snapshot.every(s=>s.source.origin==='replay')).toBe(true);
 expect(snapshot.find(s=>s.engagement)?.engagement?.id).toBe('p1');
 expect(c.snapshot({platform:'kick',channel:'other'})).toEqual([]);
 c.receive(source,{...poll,event:{...poll.event,occurredAtMs:now+1},engagement:{...poll.engagement,phase:'end'}});
 expect(c.snapshot(source).map(s=>s.event.type).sort()).toEqual(['message-pin','stream-online']);
 c.remove(source);expect(c.snapshot(source)).toEqual([]);
});

it('invalidates volatile Kick activity across a transport gap, retains learned rewards and last reported stream state',async()=>{
 const now=Date.now(),c=createEditorRewardCatalog();
 const other={platform:'kick' as const,channel:'other'};
 c.open(source);c.open(other);
 const base={...reward(),event:{...reward().event,occurredAtMs:now,receivedAtMs:now}};
 const poll={...base,event:{...base.event,type:'poll' as const},reward:undefined,engagement:{kind:'poll' as const,phase:'progress' as const,id:'p',expiresAtMs:now+30000}};
 c.receive(source,poll);
 c.receive(other,{...poll,source:{...poll.source,channelName:'other'}});
 c.receive(source,{...base,event:{...base.event,type:'message-pin'},reward:undefined,pin:{phase:'set',messageId:'m',username:'fox',text:'Pinned'}});
 c.receive(source,{...base,event:{...base.event,type:'stream-online'},reward:undefined,stream:{live:true,id:'101'}});
 c.receive(source,reward());
 c.connectionState(source,'reconnecting');
 expect(c.snapshot(source).map(s=>s.event.type)).toEqual(['stream-online']);
 expect(c.snapshot(other).map(s=>s.event.type)).toEqual(['poll']);
 expect(await c.load('browser')).toHaveLength(1);
 c.connectionState(source,'connected');
 c.receive(source,{...poll,event:{...poll.event,occurredAtMs:now+1}});
 expect(c.snapshot(source).map(s=>s.event.type).sort()).toEqual(['poll','stream-online']);
 c.connectionState(source,'error');expect(c.snapshot(source)).toEqual([]);
 expect(await c.load('browser')).toHaveLength(1);
});

it('hydrates YouTube poll snapshots by exact video ID, not broadcaster title or lowercased ID',()=>{
 const c=createEditorRewardCatalog(),a={platform:'youtube' as const,channel:'jfKfPfyJRdk'},b={platform:'youtube' as const,channel:'jfkfPfyJRdk'};
 const now=Date.now();
 const make=(channelName:string)=>({...reward(),source:{platform:'youtube' as const,channelName,channelId:'owner',origin:'replay' as const},event:{type:'poll' as const,occurredAtMs:now,receivedAtMs:now},reward:undefined,engagement:{kind:'poll' as const,id:'p',phase:'progress' as const,title:channelName}});
 c.open(a);c.open(b);c.receive(a,make(a.channel));c.receive(b,make(b.channel));
 expect(c.snapshot(a)[0]?.engagement?.title).toBe(a.channel);
 expect(c.snapshot(b)[0]?.engagement?.title).toBe(b.channel);
 c.remove(a);expect(c.snapshot(a)).toEqual([]);expect(c.snapshot(b)).toHaveLength(1);
});

it('accepts only sanitized observed Kick catalog replay, never a replayed redemption or live catalog impostor',async()=>{
 const c=createEditorRewardCatalog();c.open(source);
 const base=reward('abc','Current',2000);
 const catalog={...base,source:{...base.source,origin:'replay' as const},event:{type:'reward-catalog' as const,occurredAtMs:2000,receivedAtMs:2000},reward:{id:'abc',title:'Current',status:'observed'}};
 c.receive(source,{...catalog,source:{...catalog.source,origin:'live'}});
 c.receive(source,{...catalog,source:{...catalog.source,upstream:'other'}});
 expect(await c.load('browser')).toEqual([]);
 c.receive(source,catalog);
 c.receive(source,{...catalog,event:{...catalog.event,occurredAtMs:1000},reward:{...catalog.reward,title:'Stale'}});
 expect(await c.load('browser')).toEqual([{channel:'garden',platform:'kick',observed:true,id:'abc',title:'Current'}]);
 c.remove(source);expect(await c.load('browser')).toEqual([]);
});

it('keeps custom Power-up definition prices in Bits across authenticated catalog replay',async()=>{
 const {createBroadcastStateCache}=await import('../src/shared/broadcast-state');
 const source={platform:'twitch' as const,channel:'garden'};
 const c=createBroadcastStateCache(()=>1000);c.retainSources(new Set(['twitch:garden']));
 const signal={schemaVersion:1 as const,producer:'chatbus' as const,source:{platform:'twitch' as const,channelName:'garden',origin:'replay' as const},event:{type:'reward-catalog' as const,occurredAtMs:1000,receivedAtMs:1000},reward:{id:'p1',title:'Spark',kind:'custom-power-up' as const,bitsCost:250,enabled:true,paused:true,status:'snapshot',input:'private'}};
 c.receive(signal);
 const expected={channel:'garden',id:'p1',title:'Spark',kind:'custom-power-up',bitsCost:250,enabled:true,paused:true};
 expect(c.rewards()).toEqual([expected]);
 const replay=c.twitchRewardSnapshot();
 expect(replay[0]?.reward).toEqual({id:'p1',title:'Spark',kind:'custom-power-up',bitsCost:250,enabled:true,paused:true,status:'snapshot'});
 expect(replay[0]?.measurements).toBeUndefined();
 const editor=createEditorRewardCatalog();editor.open(source);editor.receive(source,replay[0]!);
 expect(await editor.load('browser')).toEqual([expected]);
 editor.remove(source);expect(await editor.load('browser')).toEqual([]);
});
