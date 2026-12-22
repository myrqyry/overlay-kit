import {afterEach,describe,expect,it,vi} from 'vitest';
import {loadKickEmoteCatalog} from '../src/kick-emote-catalog';
const emote=(id:string,name:string)=>({id,name,data:{host:{url:'https://cdn.7tv.app/emote/'+id,files:[{name:'2x.webp',width:64,height:64}]}}});
describe('Kick emote catalog',()=>{
 afterEach(()=>vi.unstubAllGlobals());
 it('uses the broadcaster user ID, not channel or chatroom ID',async()=>{
  const fetcher=vi.fn(async(input:string|URL|Request)=>{
   const url=String(input);
   if(url.endsWith('/api/v2/channels/fixture-catalog'))return Response.json({id:99,user_id:676,slug:'fixture-catalog',chatroom:{id:42}});
   if(url.endsWith('/emote-sets/global'))return Response.json({emotes:[emote('global','Global')]});
   if(url.endsWith('/users/kick/676'))return Response.json({emote_set:{id:'fixture-set'}});
   if(url.endsWith('/emote-sets/fixture-set'))return Response.json({emotes:[emote('local','Local')]});
   return new Response('',{status:404});
  });
  vi.stubGlobal('fetch',fetcher);
  const result=await loadKickEmoteCatalog('fixture-catalog');
  expect(result.complete).toBe(true);
  expect(Object.keys(result.emotes).sort()).toEqual(['Global','Local']);
  expect(fetcher.mock.calls.map(([url])=>String(url))).toContain('https://7tv.io/v3/users/kick/676');
 });
 it('retains global artwork when broadcaster metadata is incomplete',async()=>{
  vi.stubGlobal('fetch',vi.fn(async(input:string|URL|Request)=>{
   const url=String(input);
   if(url.endsWith('/api/v2/channels/fixture-missing-user'))return Response.json({id:98,slug:'fixture-missing-user',chatroom:{id:43}});
   if(url.endsWith('/emote-sets/global'))return Response.json({emotes:[emote('global','Global')]});
   return new Response('',{status:404});
  }));
  const result=await loadKickEmoteCatalog('fixture-missing-user');
  expect(result.complete).toBe(false);
  expect(Object.keys(result.emotes)).toEqual(['Global']);
  expect(result.providers).toContainEqual({provider:'7tv',scope:'channel',ok:false,count:0});
 });
 it('treats an absent optional 7TV account as an empty successful catalog',async()=>{
  vi.stubGlobal('fetch',vi.fn(async(input:string|URL|Request)=>{
   const url=String(input);
   if(url.endsWith('/api/v2/channels/fixture-no-account'))return Response.json({id:97,user_id:677,slug:'fixture-no-account',chatroom:{id:44}});
   if(url.endsWith('/emote-sets/global'))return Response.json({emotes:[emote('global','Global')]});
   return new Response('',{status:404});
  }));
  const result=await loadKickEmoteCatalog('fixture-no-account');
  expect(result.complete).toBe(true);
  expect(Object.keys(result.emotes)).toEqual(['Global']);
 });
});
