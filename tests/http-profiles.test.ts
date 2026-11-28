// @vitest-environment node
import {describe,it,expect} from 'vitest';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLiveServer} from '../server/http';
const source={connect(){return {close(){}};},emotes:async()=>({complete:true,emotes:{}})};
describe('local named source profiles',()=>{
 it('validates, persists and streams only the matching view/name; rejects foreign writes',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'overlay-profiles-'));
  const opts={port:0,source,configPath:join(dir,'channels.json'),profilePath:join(dir,'profiles.json'),oauthFile:join(dir,'oauth.json')};
  let server=await createLiveServer(opts);
  let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
  try{
   const publish=(view:string,name:string,query:string,origin=server.address)=>fetch(server.address+'/api/profiles',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({view,name,query})});
   expect((await publish('chat','main','font=31','https://foreign.example')).status).toBe(403);
   expect((await publish('chat','../x','font=31')).status).toBe(400);
   expect((await publish('bad','main','font=31')).status).toBe(400);
   expect((await publish('chat','main','font=31&token=secret&eventFont=50')).status).toBe(200);
   expect((await publish('events','main','eventFont=44')).status).toBe(200);
   const get=()=>fetch(server.address+'/api/profiles?view=chat&name=main').then(r=>r.json());
   expect(await get()).toMatchObject({view:'chat',name:'main',query:'font=31'});
   expect(readFileSync(opts.profilePath,'utf8')).not.toContain('secret');
   const stream=await fetch(server.address+'/api/profiles/stream?view=chat&name=main');
   expect(stream.headers.get('content-type')).toContain('text/event-stream');
   reader=stream.body!.getReader();const decoder=new TextDecoder();
   expect(decoder.decode((await reader.read()).value)).toContain('font=31');
   await publish('events','main','eventFont=52');
   await publish('chat','main','font=36');
   const next=decoder.decode((await reader.read()).value);
   expect(next).toContain('font=36');expect(next).not.toContain('eventFont');
   await reader.cancel();reader=undefined;
   await server.close();server=await createLiveServer(opts);
   expect(await get()).toMatchObject({query:'font=36'});
   expect((await fetch(server.address+'/api/profiles?view=chat&name=missing')).status).toBe(404);
  }finally{await reader?.cancel();await server.close();rmSync(dir,{recursive:true,force:true});}
 });
});
