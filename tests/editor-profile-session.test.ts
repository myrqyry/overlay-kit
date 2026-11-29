import {afterEach,describe,it,expect,vi} from 'vitest';
import {createEditorProfileSession,createBrowserProfileAdapter,createRelayProfileAdapter} from '../src/editor-profile-session';
import {publishBrowserSourceProfile,readBrowserSourceProfile} from '../src/browser-source-profiles';
import type {SourceProfile} from '../src/source-profiles';
afterEach(()=>localStorage.clear());
const profile=(query:string):SourceProfile=>({view:'chat',name:'main',query});
describe('editor profile lifecycle',()=>{
 it('recovers saved settings explicitly, rejects stale writes and stops syncing without losing the saved profile',async()=>{
  publishBrowserSourceProfile(profile('font=31'));
  const session=createEditorProfileSession(()=>createBrowserProfileAdapter(),()=>{});
  session.publish('chat','main','font=40');
  await vi.waitFor(()=>expect(session.state('chat').error).toContain('changed'));
  expect(readBrowserSourceProfile('chat','main')?.query).toBe('font=31');
  expect(session.resume('chat','main')?.query).toBe('font=31');
  session.commit('chat','font=32');
  await vi.waitFor(()=>expect(session.state('chat').saved?.query).toBe('font=32'));
  publishBrowserSourceProfile(profile('font=36'),'font=32');
  session.commit('chat','font=42');
  await vi.waitFor(()=>expect(session.state('chat').attached).toBe(false));
  expect(session.state('chat').saved?.query).toBe('font=36');
  expect(session.resume('chat','main')?.query).toBe('font=36');
  session.stop('chat');session.commit('chat','font=45');
  expect(readBrowserSourceProfile('chat','main')?.query).toBe('font=36');
 });
 it('coalesces relay writes while a save is pending and discards queued edits on stop',async()=>{
  const requests:SourceProfile[]=[];const complete:Array<()=>void>=[];
  const adapter=createRelayProfileAdapter(async(_url,init)=>{
   const snapshot=JSON.parse(String(init?.body)) as SourceProfile;requests.push(snapshot);
   await new Promise<void>(resolve=>complete.push(resolve));return Response.json(snapshot);
  });
  const session=createEditorProfileSession(()=>adapter,()=>{});
  session.publish('chat','main','font=28');session.commit('chat','font=31');session.commit('chat','font=34');
  expect(requests.map(p=>p.query)).toEqual(['font=28']);
  complete.shift()!();await vi.waitFor(()=>expect(requests.map(p=>p.query)).toEqual(['font=28','font=34']));
  session.commit('chat','font=42');session.stop('chat');
  complete.shift()!();await vi.waitFor(()=>expect(session.state('chat').busy).toBe(false));
  expect(session.state('chat').saved?.query).toBe('font=34');
  expect(requests).toHaveLength(2);
 });
 it('keeps view state independent and refuses mismatched relay responses',async()=>{
  const adapter=createRelayProfileAdapter(async()=>Response.json({view:'wall',name:'main',query:'font=31'}));
  const session=createEditorProfileSession(()=>adapter,()=>{});
  session.rename('wall','other');session.publish('chat','main','font=31');
  await vi.waitFor(()=>expect(session.state('chat').error).toContain('did not match'));
  expect(session.state('chat').saved).toBeUndefined();
  expect(session.state('wall').name).toBe('other');
 });
 it('scopes deletion and keeps saved settings when a version conflict occurs',()=>{
  const adapter=createBrowserProfileAdapter(),session=createEditorProfileSession(()=>adapter,()=>{});
  publishBrowserSourceProfile(profile('font=31'));
  const old=session.list('chat')[0]!;
  publishBrowserSourceProfile(profile('font=32'),'font=31');
  expect(()=>session.remove(old)).toThrow(/changed/);
  session.remove(session.list('chat')[0]!);
  expect(session.list('chat')).toEqual([]);
 });
});
