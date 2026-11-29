import {describe,it,expect,vi,afterEach} from 'vitest';
import {createSharedBrowserTransport} from '../src/shared-browser-transport';
import type {SharedPacket} from '../src/shared-browser-transport';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import type {ViewerSource} from '../src/channel-choice';
afterEach(()=>vi.useRealTimers());
function setup(){
 const starts:{source:ViewerSource;emit:(packet:SharedPacket)=>void;dispose:ReturnType<typeof vi.fn>}[]=[];
 const transport=createSharedBrowserTransport((source,emit)=>{
  const dispose=vi.fn();starts.push({source,emit,dispose});
  emit({type:'status',value:{platform:source.platform,channel:source.channel,state:'connected',emotes:'ready',badges:'ready',error:null}});
  return {dispose};
 });
 return {starts,transport};
}
describe('shared browser transport ownership',()=>{
 it('shares normalized room identity and keeps surviving clients live',()=>{
  const {starts,transport}=setup();
  const a=vi.fn(),b=vi.fn(),c=vi.fn();
  const one=transport.subscribe({platform:'twitch',channel:'Example'},a);
  const two=transport.subscribe({platform:'twitch',channel:'example'},b);
  const three=transport.subscribe({platform:'kick',channel:'example'},c);
  expect(starts).toHaveLength(2);
  expect(b).toHaveBeenCalledWith(expect.objectContaining({type:'status',value:expect.objectContaining({state:'connected'})}));
  a.mockClear();b.mockClear();c.mockClear();
  const packet:SharedPacket={type:'event',value:{type:'clear'}};
  starts[0]!.emit(packet);
  expect(a).toHaveBeenCalledWith(packet);expect(b).toHaveBeenCalledWith(packet);expect(c).not.toHaveBeenCalled();
  one.dispose();a.mockClear();starts[0]!.emit(packet);
  expect(a).not.toHaveBeenCalled();expect(starts[0]!.dispose).not.toHaveBeenCalled();
  two.dispose();expect(starts[0]!.dispose).toHaveBeenCalledOnce();
  b.mockClear();starts[0]!.emit(packet);expect(b).not.toHaveBeenCalled();
  three.dispose();expect(starts[1]!.dispose).toHaveBeenCalledOnce();
 });
 it('does not accept credentials-bearing providers and does not replay transient events',()=>{
  const {starts,transport}=setup();const a=vi.fn(),b=vi.fn();
  expect(()=>transport.subscribe({platform:'youtube',channel:'jfKfPfyJRdk'},a)).toThrow();
  const one=transport.subscribe({platform:'twitch',channel:'example'},a);
  starts[0]!.emit({type:'event',value:{type:'clear'}});
  const two=transport.subscribe({platform:'twitch',channel:'example'},b);
  expect(b.mock.calls.map(([packet])=>packet.type)).toEqual(['status']);
  one.dispose();two.dispose();
 });
 it('hydrates only current widgets as replay, scoped to the channel',()=>{
  const {starts,transport}=setup();const a=vi.fn(),b=vi.fn(),c=vi.fn();
  const source={platform:'kick',channel:'garden'} as const;
  const one=transport.subscribe(source,a);
  const now=Date.now();
  const base={schemaVersion:1,producer:'chatbus',source:{platform:'kick',channelName:'garden',channelId:'20',origin:'live'}} as const;
  const signal=(type:SocialSignalV1['event']['type'],fields:Partial<SocialSignalV1>,time=now):SharedPacket=>({type:'signal',value:{...base,event:{type,occurredAtMs:time,receivedAtMs:time},...fields}});
  const pin=signal('message-pin',{pin:{phase:'set',messageId:'m1',text:'Notice',username:'fox',expiresAtMs:now+120_000}});
  const stream=signal('stream-online',{stream:{live:true,id:'101',title:'Night stream'}});
  const poll=signal('poll',{engagement:{kind:'poll',id:'p1',phase:'progress',title:'Choose',choices:[{id:'a',title:'Left',votes:7}],expiresAtMs:now+120_000}});
  for(const packet of [pin,stream,poll,signal('reward-redemption',{reward:{id:'r1',title:'Thunder'}})])starts[0]!.emit(packet);
  const two=transport.subscribe(source,b);
  expect(b.mock.calls.map(([p])=>p.type==='signal'?[p.value.event.type,p.value.source.origin]:p.type)).toEqual(['status',['poll','replay'],['message-pin','replay'],['stream-online','replay']]);
  const other=transport.subscribe({platform:'kick',channel:'other'},c);
  expect(c.mock.calls.map(([p])=>p.type)).toEqual(['status']);
  starts[0]!.emit({type:'status',value:{...source,state:'reconnecting',emotes:'idle',badges:'idle',error:null}});
  const late=vi.fn(),three=transport.subscribe(source,late);
  expect(late.mock.calls.map(([p])=>p.type==='signal'?p.value.event.type:p.type)).toEqual(['status','stream-online']);
  starts[0]!.emit({type:'status',value:{...source,state:'connected',emotes:'ready',badges:'ready',error:null}});
  starts[0]!.emit(pin);
  starts[0]!.emit(signal('message-unpin',{pin:{phase:'remove',messageId:'m1'}},now+1));
  const after=vi.fn(),four=transport.subscribe(source,after);
  expect(after.mock.calls.map(([p])=>p.type==='signal'?p.value.event.type:p.type)).toEqual(['status','stream-online']);
  one.dispose();two.dispose();three.dispose();four.dispose();other.dispose();
 });
 it('hydrates observed Kick reward definitions without replaying a redemption or its actor/input',async()=>{
  const {starts,transport}=setup(),source={platform:'kick',channel:'garden'} as const;
  const one=transport.subscribe(source,vi.fn());
  const now=Date.now();
  const redemption:SocialSignalV1={schemaVersion:1,producer:'chatbus',source:{...source,channelName:source.channel,origin:'live',upstream:'kick-native'},event:{type:'reward-redemption',occurredAtMs:now,receivedAtMs:now,id:'private-redemption'},actor:{platform:'kick',username:'private-viewer'},reward:{id:'AbC',title:'Thunder',cost:25,input:'private input',redemptionId:'private-redemption'}};
  starts[0]!.emit({type:'signal',value:redemption});
  const received:SharedPacket[]=[];
  const two=transport.subscribe(source,p=>received.push(p));
  const snapshot=received.filter(p=>p.type==='signal').map(p=>p.value);
  expect(snapshot).toEqual([{schemaVersion:1,producer:'chatbus',source:{platform:'kick',channelName:'garden',origin:'replay',upstream:'kick-native'},event:{type:'reward-catalog',occurredAtMs:now,receivedAtMs:now},reward:{id:'AbC',title:'Thunder',cost:25,status:'observed'}}]);
  const {createEditorRewardCatalog}=await import('../src/editor-reward-catalog');
  const editor=createEditorRewardCatalog();editor.open(source);
  for(const signal of snapshot)editor.receive(source,signal);
  expect(await editor.load('browser')).toEqual([{channel:'garden',platform:'kick',observed:true,id:'AbC',title:'Thunder',cost:25}]);
  starts[0]!.emit({type:'signal',value:{...redemption,event:{type:'broadcast-state-reset',occurredAtMs:now+1,receivedAtMs:now+1},reward:undefined}});
  const after=vi.fn(),three=transport.subscribe(source,after);
  expect(after.mock.calls.map(([p])=>p.type)).toEqual(['status']);
  one.dispose();two.dispose();three.dispose();
 });
 it('shares YouTube only with the same explicit key, revokes its sessions without touching public chat',()=>{
  const starts:{source:ViewerSource;key?:string;emit:(p:SharedPacket)=>void;dispose:ReturnType<typeof vi.fn>}[]=[];
  const transport=createSharedBrowserTransport((source,emit,key)=>{
   const dispose=vi.fn();starts.push({source,key,emit,dispose});return {dispose};
  });
  const source={platform:'youtube',channel:'jfKfPfyJRdk'} as const;
  const a=vi.fn(),b=vi.fn(),c=vi.fn(),revoked=vi.fn();
  const first={apiKey:'AIza'+'A'.repeat(35),fingerprint:'a'.repeat(64)};
  const second={apiKey:'AIza'+'B'.repeat(35),fingerprint:'b'.repeat(64)};
  expect(()=>transport.subscribe(source,a)).toThrow();
  const one=transport.subscribe(source,a,undefined,first,revoked);
  const two=transport.subscribe(source,b,undefined,first,revoked);
  const other=transport.subscribe(source,c,undefined,second);
  const publicSource=transport.subscribe({platform:'twitch',channel:'garden'},vi.fn());
  expect(starts.map(s=>s.key)).toEqual([first.apiKey,second.apiKey,undefined]);
  const poll:SharedPacket={type:'signal',value:{schemaVersion:1,producer:'chatbus',source:{platform:'youtube',channelName:source.channel,origin:'live'},event:{type:'poll',occurredAtMs:Date.now(),receivedAtMs:Date.now()},engagement:{kind:'poll',id:'p1',phase:'progress',title:'Choose'}}};
  starts[0]!.emit(poll);expect(a).toHaveBeenCalledWith(poll);expect(b).toHaveBeenCalledWith(poll);expect(c).not.toHaveBeenCalled();
  const late=vi.fn(),three=transport.subscribe(source,late,undefined,first,revoked);
  expect(late).toHaveBeenCalledWith(expect.objectContaining({type:'signal',value:expect.objectContaining({source:expect.objectContaining({origin:'replay'})})}));
  transport.revokeYouTubeCredential(first.fingerprint);
  expect(revoked).toHaveBeenCalledTimes(3);expect(starts[0]!.dispose).toHaveBeenCalledOnce();expect(starts[1]!.dispose).not.toHaveBeenCalled();expect(starts[2]!.dispose).not.toHaveBeenCalled();
  a.mockClear();starts[0]!.emit(poll);expect(a).not.toHaveBeenCalled();
  one.dispose();two.dispose();three.dispose();other.dispose();publicSource.dispose();
 });
 it('revokes all affected YouTube rooms even if one subscriber notification throws',()=>{
  const {starts,transport}=setup();const key={apiKey:'AIza'+'A'.repeat(35),fingerprint:'a'.repeat(64)};
  const one=transport.subscribe({platform:'youtube',channel:'jfKfPfyJRdk'},vi.fn(),undefined,key,()=>{throw Error('closed port');});
  const other=vi.fn(),two=transport.subscribe({platform:'youtube',channel:'abcdefghijk'},vi.fn(),undefined,key,other);
  expect(()=>transport.revokeYouTubeCredential(key.fingerprint)).not.toThrow();
  expect(other).toHaveBeenCalledOnce();expect(starts.map(s=>s.dispose.mock.calls.length)).toEqual([1,1]);
  one.dispose();two.dispose();
 });
 it('bounds abandoned YouTube readers to a shorter lease',()=>{
  vi.useFakeTimers();const {starts,transport}=setup();
  const key={apiKey:'AIza'+'A'.repeat(35),fingerprint:'a'.repeat(64)},expire=vi.fn();
  transport.subscribe({platform:'youtube',channel:'jfKfPfyJRdk'},vi.fn(),expire,key);
  vi.advanceTimersByTime(3*60_000);
  expect(expire).toHaveBeenCalledOnce();expect(starts[0]!.dispose).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
 });
 it('expires abandoned subscribers without disconnecting a renewed one',()=>{
  vi.useFakeTimers();
  const {starts,transport}=setup();const a=vi.fn(),b=vi.fn();
  const one=transport.subscribe({platform:'twitch',channel:'example'},a);
  const two=transport.subscribe({platform:'twitch',channel:'example'},b);
  vi.advanceTimersByTime(9*60_000);two.renew();
  vi.advanceTimersByTime(2*60_000);a.mockClear();b.mockClear();
  starts[0]!.emit({type:'event',value:{type:'clear'}});
  expect(a).not.toHaveBeenCalled();expect(b).toHaveBeenCalledOnce();
  one.dispose();two.dispose();expect(starts[0]!.dispose).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
 });
 it('does not retain a failed startup or disconnect a replacement from a stale callback',()=>{
  let attempts=0;const callbacks:((packet:SharedPacket)=>void)[]=[];
  const transport=createSharedBrowserTransport((_source,emit)=>{
   callbacks.push(emit);if(++attempts===1)throw Error('startup failed');return {dispose:vi.fn()};
  });
  const source={platform:'twitch',channel:'example'} as const,a=vi.fn(),b=vi.fn();
  expect(()=>transport.subscribe(source,a)).toThrow('startup failed');
  const next=transport.subscribe(source,b);callbacks[0]!({type:'event',value:{type:'clear'}});
  expect(b).not.toHaveBeenCalled();
  callbacks[1]!({type:'event',value:{type:'clear'}});expect(b).toHaveBeenCalledOnce();next.dispose();
 });
});
