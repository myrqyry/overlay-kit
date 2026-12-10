// @vitest-environment node
import {expect,it} from 'vitest';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createLiveServer} from '../server/http';
import {restoreStageLayout,updateStageRegion} from '../src/stage-layout';
const source={connect(){return {close(){}};},emotes:async()=>({complete:true,emotes:{}})};
it('persists scoped layout revisions, streams only matching format, rejects stale and foreign writes',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'overlay-stage-layouts-'));
 const opts={port:0,source,configPath:join(dir,'channels.json'),profilePath:join(dir,'profiles.json'),stageLayoutPath:join(dir,'stages.json'),oauthFile:join(dir,'oauth.json')};
 let host=await createLiveServer(opts);
 let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
 const initial=restoreStageLayout(null),geometry={order:initial.order,regions:initial.regions};
 const publish=(name:string,format:string,expected:string|null,layout:unknown,origin=host.address)=>fetch(host.address+'/api/stage-layouts',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({name,format,expected,geometry:layout})});
 const get=(name='main',format='landscape')=>fetch(host.address+'/api/stage-layouts?'+new URLSearchParams({name,format}));
 try{
  expect((await publish('main','landscape',null,geometry,'https://foreign.invalid')).status).toBe(403);
  expect((await publish('../bad','landscape',null,geometry)).status).toBe(400);
  expect((await publish('main','landscape',null,{...geometry,order:['chat','chat']})).status).toBe(400);
  expect((await get()).status).toBe(404);
  const first=await publish('main','landscape',null,{...geometry,token:'not stored'});
  expect(first.status).toBe(200);const saved=await first.json();
  expect(saved.geometry).toEqual(geometry);
  expect((await publish('main','landscape',null,geometry)).status).toBe(409);
  const response=await fetch(host.address+'/api/stage-layouts/stream?name=main&format=landscape');
  expect(response.headers.get('content-type')).toContain('text/event-stream');
  reader=response.body!.getReader();const decoder=new TextDecoder();
  expect(decoder.decode((await reader.read()).value)).toContain(saved.revision);
  expect((await publish('main','portrait',null,geometry)).status).toBe(200);
  const changed=updateStageRegion(initial,'chat',{x:60,y:0,width:40,height:100});
  const updated=await publish('main','landscape',saved.revision,{order:changed.order,regions:changed.regions});
  expect(updated.status).toBe(200);const record=await updated.json();
  expect(decoder.decode((await reader.read()).value)).toContain(record.revision);
  expect((await publish('main','landscape',saved.revision,geometry)).status).toBe(409);
  expect(readFileSync(opts.stageLayoutPath,'utf8')).not.toContain('not stored');
  await reader.cancel();reader=undefined;await host.close();host=await createLiveServer(opts);
  expect(await (await get()).json()).toEqual(record);
 }finally{await reader?.cancel();await host.close();rmSync(dir,{recursive:true,force:true});}
});

it('persists normalized stage appearance and membership, preserves them on old geometry-only writes',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'overlay-stage-content-'));
 const opts={port:0,source,configPath:join(dir,'channels.json'),profilePath:join(dir,'profiles.json'),stageLayoutPath:join(dir,'stages.json'),oauthFile:join(dir,'oauth.json')};
 let host=await createLiveServer(opts);
 const initial=restoreStageLayout(null),geometry={order:initial.order,regions:initial.regions};
 const presentation={enabled:['chat'],appearance:{wall:'',avatars:'',chat:'font=36&source=twitch:private&token=secret',events:''}};
 const publish=(body:unknown)=>fetch(host.address+'/api/stage-layouts',{method:'POST',headers:{Origin:host.address,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const scope={name:'content',format:'landscape'};
 try{
  expect((await publish({...scope,expected:null,geometry,presentation:{...presentation,enabled:['invalid']}})).status).toBe(400);
  const response=await publish({...scope,expected:null,geometry,presentation});
  expect(response.status).toBe(200);const first=await response.json();
  expect(first.presentation).toEqual({...presentation,appearance:{...presentation.appearance,chat:'font=36'}});
  const unchanged=await (await publish({...scope,expected:first.revision,geometry})).json();
  expect(unchanged).toEqual(first);
  const next=await (await publish({...scope,expected:first.revision,geometry,presentation:{...first.presentation,enabled:[]}})).json();
  expect(next.revision).not.toBe(first.revision);
  expect(next.presentation.enabled).toEqual([]);
  expect(readFileSync(opts.stageLayoutPath,'utf8')).not.toMatch(/private|secret|source=twitch/);
  await host.close();host=await createLiveServer(opts);
  expect(await (await fetch(host.address+'/api/stage-layouts?name=content&format=landscape')).json()).toEqual(next);
 }finally{await host.close();rmSync(dir,{recursive:true,force:true});}
});
