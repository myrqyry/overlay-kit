// @vitest-environment node
import {expect,it} from 'vitest';
import {request} from 'node:http';
import {createSystemMediaReader,normalizeSystemMedia} from '../server/system-media';
import {createLiveServer} from '../server/http';
const snapshot={version:1,players:[{id:'org.mpris.MediaPlayer2.test',title:'Song',artist:'Artist',album:'Album',status:'Playing',positionMs:5000,durationMs:120000}]};
it('projects only bounded media metadata, not paths or tokens',()=>{
 const result=normalizeSystemMedia({...snapshot,players:[{...snapshot.players[0],artUrl:'file:///private',token:'secret'}]});
 expect(result).toEqual(snapshot);
 expect(normalizeSystemMedia({version:1,players:[{...snapshot.players[0],positionMs:-1}]})).toBeNull();
});
it('coalesces simultaneous reads and expires cache without retaining a failed snapshot',async()=>{
 let now=0,calls=0;
 const reader=createSystemMediaReader(async()=>{calls++;if(calls===2)throw Error('unavailable');return snapshot;},()=>now);
 expect(await Promise.all([reader.read(),reader.read()])).toEqual([snapshot,snapshot]);
 expect(calls).toBe(1);now=500;
 expect(await reader.read()).toEqual(snapshot);
 now=2001;expect(await reader.read()).toBeNull();expect(calls).toBe(2);
 reader.close();expect(await reader.read()).toBeNull();
});
it('uses a local opt-in GET only route, rejects cross-origin and foreign host requests',async()=>{
 const opts={port:0,restore:false,source:{connect(){return {close(){}};},emotes:async()=>({complete:true,emotes:{}})}};
 let host=await createLiveServer(opts);
 try{expect((await fetch(host.address+'/api/system-media')).status).toBe(404);}finally{await host.close();}
 host=await createLiveServer({...opts,systemMedia:async()=>snapshot});
 try{
  const url=host.address+'/api/system-media';
  const result=await fetch(url);
  expect(result.status).toBe(200);expect(await result.json()).toEqual(snapshot);
  expect((await fetch(url,{headers:{Origin:'https://foreign.invalid'}})).status).toBe(403);
  expect(await new Promise((resolve,reject)=>{const req=request(url,{headers:{Host:'foreign.invalid'}},res=>{res.resume();resolve(res.statusCode);});req.on('error',reject);req.end();})).toBe(403);
  expect((await fetch(url,{method:'POST'})).status).toBe(405);
 }finally{await host.close();}
});

it('accepts only bounded inline JPEG artwork, ignoring unsafe artwork independently of metadata',()=>{
 const artwork='data:image/jpeg;base64,/9j/2Q==';
 expect(normalizeSystemMedia({version:1,players:[{...snapshot.players[0],artwork}]}))
 .toEqual({version:1,players:[{...snapshot.players[0],artwork}]});
 for(const value of ['https://outside.invalid/a.jpg','file:///private.png','data:image/svg+xml;base64,AAAA','data:image/jpeg;base64,'+'A'.repeat(44000)])
  expect(normalizeSystemMedia({version:1,players:[{...snapshot.players[0],artwork:value}]})).toEqual(snapshot);
});
