import {afterEach,describe,expect,it,vi} from 'vitest';
import {createSharedBrowserTransport,type SharedPacket,type TwitchWorkerCredential} from '../src/shared-browser-transport';
import type {ViewerSource} from '../src/channel-choice';
const owner={platform:'twitch',channel:'garden'} as const;
const auth:TwitchWorkerCredential={clientId:'public-client',accessToken:'synthetic-token',fingerprint:'a'.repeat(64)};
function setup(){
 const starts:{source:ViewerSource;emit:(p:SharedPacket)=>void;auth?:TwitchWorkerCredential;lost?:()=>void;dispose:ReturnType<typeof vi.fn>}[]=[];
 const transport=createSharedBrowserTransport((source,emit,_key,auth,lost)=>{
  const dispose=vi.fn();starts.push({source,emit,auth,lost,dispose});return {dispose};
 });
 return {starts,transport};
}
afterEach(()=>vi.useRealTimers());
describe('shared owner-authorized Twitch rooms',()=>{
 it('shares only matching explicit credentials; public consumers never receive authenticated events',()=>{
  const {starts,transport}=setup(),a=vi.fn(),b=vi.fn(),publicFeed=vi.fn();
  const one=transport.subscribe(owner,a,undefined,auth);
  const two=transport.subscribe({...owner,channel:'GARDEN'},b,undefined,auth);
  const pub=transport.subscribe(owner,publicFeed);
  expect(starts).toHaveLength(2);
  expect(()=>transport.subscribe(owner,vi.fn(),undefined,{...auth,fingerprint:'b'.repeat(64)})).toThrow();
  expect(()=>transport.subscribe({...owner,channel:'other'},vi.fn(),undefined,auth)).toThrow();
  expect(()=>transport.subscribe({platform:'kick',channel:'garden'},vi.fn(),undefined,auth)).toThrow();
  const packet:SharedPacket={type:'event',value:{type:'clear'}};
  starts[0]!.emit(packet);expect(a).toHaveBeenCalledWith(packet);expect(b).toHaveBeenCalledWith(packet);expect(publicFeed).not.toHaveBeenCalled();
  one.dispose();expect(starts[0]!.dispose).not.toHaveBeenCalled();two.dispose();expect(starts[0]!.dispose).toHaveBeenCalledOnce();pub.dispose();
 });
 it('hydrates current reward definitions and widgets without old redemptions; revokes every matching port',()=>{
  const {starts,transport}=setup(),revoked=vi.fn(),a=vi.fn(),b=vi.fn();
  const one=transport.subscribe(owner,a,undefined,auth,revoked);
  const now=Date.now(),base={schemaVersion:1 as const,producer:'chatbus' as const,source:{platform:'twitch' as const,channelName:'garden',origin:'live' as const}};
  starts[0]!.emit({type:'signal',value:{...base,event:{type:'reward-catalog',occurredAtMs:now,receivedAtMs:now},reward:{id:'r1',title:'Song',cost:5,enabled:true,status:'snapshot',input:'private'}}});
  starts[0]!.emit({type:'signal',value:{...base,event:{type:'reward-redemption',occurredAtMs:now,receivedAtMs:now},reward:{id:'r1',title:'Song',input:'private'}}});
  starts[0]!.emit({type:'signal',value:{...base,event:{type:'poll',occurredAtMs:now,receivedAtMs:now},engagement:{kind:'poll',id:'p1',phase:'progress',title:'Choose'}}});
  const two=transport.subscribe(owner,b,undefined,auth,revoked);
  expect(b.mock.calls.map(([p])=>p.value.event.type)).toEqual(['poll','reward-catalog']);
  expect(JSON.stringify(b.mock.calls)).not.toContain('private');
  expect(b.mock.calls[1]![0].value.reward).toEqual({id:'r1',title:'Song',cost:5,enabled:true,status:'snapshot'});
  starts[0]!.lost!();expect(revoked).toHaveBeenCalledTimes(2);expect(starts[0]!.dispose).toHaveBeenCalledOnce();
  const next=transport.subscribe(owner,vi.fn(),undefined,{...auth,fingerprint:'b'.repeat(64)});
  starts[0]!.lost!();expect(starts[1]!.dispose).not.toHaveBeenCalled();
  one.dispose();two.dispose();next.dispose();
 });
 it('expires abandoned authenticated ports and supports explicit scoped revocation',()=>{
  vi.useFakeTimers();const {starts,transport}=setup(),expired=vi.fn(),revoked=vi.fn();
  const one=transport.subscribe(owner,vi.fn(),expired,auth,revoked);
  const two=transport.subscribe(owner,vi.fn(),undefined,auth,revoked);
  vi.advanceTimersByTime(120000);two.renew();vi.advanceTimersByTime(60000);
  expect(expired).toHaveBeenCalledOnce();expect(starts[0]!.dispose).not.toHaveBeenCalled();
  transport.revokeTwitchCredential('b'.repeat(64));expect(revoked).not.toHaveBeenCalled();
  transport.revokeTwitchCredential(auth.fingerprint);expect(revoked).toHaveBeenCalledOnce();expect(starts[0]!.dispose).toHaveBeenCalledOnce();
  one.dispose();two.dispose();expect(vi.getTimerCount()).toBe(0);
 });
});
