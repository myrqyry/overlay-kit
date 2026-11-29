import {describe,it,expect,vi} from 'vitest';
import {createBrowserKickRoleLoader} from '../src/kick-role-runtime';
import {createKickRolesHandler} from '../server/entries/kick-roles';
import type {IncomingMessage,ServerResponse} from 'node:http';

const body='<path fill="#123456" d="M0 0h20v20H0Z"/>';
describe('runtime Kick artwork retrieval',()=>{
 it('coalesces browser reads, validates exact roles and never accepts upstream markup outside the sanitizer',async()=>{
  let finish!:(v:Response)=>void;
  const fetcher=vi.fn(()=>new Promise<Response>(resolve=>{finish=resolve;}));
  const load=createBrowserKickRoleLoader(fetcher);
  const a=load('first'),b=load('second');
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher).toHaveBeenCalledWith('https://overlaykit.vercel.app/api/kick-roles',expect.objectContaining({credentials:'omit',redirect:'error'}));
  finish(Response.json({schema:1,roles:{moderator:body,verified:'<script/>','gift-1':body,unknown:body}}));
  expect(await a).toEqual({moderator:body,'gift-1':body});
  expect(await b).toEqual(await a);
  await load('third');expect(fetcher).toHaveBeenCalledTimes(1);
 });
 it('uses a short failure cache and recovers without changing chat semantics',async()=>{
  let now=0;
  const fetcher=vi.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(Response.json({schema:1,roles:{verified:body}}));
  const load=createBrowserKickRoleLoader(fetcher,()=>now);
  expect(await load('first')).toEqual({});
  expect(await load('second')).toEqual({});
  expect(fetcher).toHaveBeenCalledTimes(1);
  now=6*60*1000;expect(await load('first')).toEqual({verified:body});
 });
 it('serves only validated runtime roles, not arbitrary upstream URLs or credentials',async()=>{
  const loader=vi.fn(async()=>({moderator:body,verified:'<script/>'}));
  const handler=createKickRolesHandler(loader);
  const response=()=>({writeHead:vi.fn(),end:vi.fn()});
  const res=response();
  await handler({method:'GET',url:'/api/kick-roles'} as IncomingMessage,res as unknown as ServerResponse);
  expect(loader).toHaveBeenCalledWith('gaules');
  expect(res.writeHead).toHaveBeenCalledWith(200,expect.objectContaining({'access-control-allow-origin':'*'}));
  expect(JSON.parse(res.end.mock.calls[0]![0])).toEqual({schema:1,roles:{moderator:body}});
  const bad=response();
  await handler({method:'GET',url:'/api/kick-roles?url=https://example.com'} as IncomingMessage,bad as unknown as ServerResponse);
  expect(bad.writeHead).toHaveBeenCalledWith(400,expect.anything());
  expect(loader).toHaveBeenCalledTimes(1);
 });
});
