// @vitest-environment node
import {it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {createLiveServer} from '../server/http';
import {DEFAULT_OPTIONS,normalizeOptions,readOptions,writeOptions,optionsForEditor} from '../src/options';
const url='https://static-cdn.jtvnw.net/emoticons/v2/25/default/dark/3.0';
it('round trips wall-only animation quality, preserving original by default',()=>{
 expect(DEFAULT_OPTIONS.wallAnimationQuality).toBe('original');
 expect(optionsForEditor('wall',false).some(o=>o.key==='wallAnimationQuality')).toBe(true);
 expect(optionsForEditor('chat',true).some(o=>o.key==='wallAnimationQuality')).toBe(false);
 for(const wallAnimationQuality of ['atlas','half','static'] as const){
  const options=normalizeOptions({wallAnimationQuality});
  expect(readOptions('?'+writeOptions(options,'wall'),'wall').wallAnimationQuality).toBe(wallAnimationQuality);
  expect(writeOptions(options,'chat')).not.toContain('wallAnimationQuality');
 }
});
it('serves only explicitly prepared local cache entries via the real loopback host',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'atlas-cache-test-'));
 const cache=join(dir,'cache');mkdirSync(cache);
 let host:Awaited<ReturnType<typeof createLiveServer>>|undefined;
 try{
  const hash=createHash('sha256').update(url).digest('hex');
  // Actual tiny RGBA PNG fixture; conversion itself is independently tested
  // by the optional Python suite and real browser smoke.
  for(const halfFrames of [false,true]){
   const target=join(cache,hash+(halfFrames?'-half':'-full'));
   mkdirSync(target);
   const width=halfFrames?10:20,height=10;
   const manifest={version:1,sourceUrl:url,sourceSha256:'a'.repeat(64),sourceFormat:'PNG',sourceFrames:2,halfFrames,loop:0,image:'atlas.png',width,height,frameWidth:8,frameHeight:8,durationMs:150,frames:halfFrames?[{x:1,y:1,durationMs:150}]:[{x:1,y:1,durationMs:50},{x:11,y:1,durationMs:100}]};
   writeFileSync(join(target,'atlas.json'),JSON.stringify(manifest));
   writeFileSync(join(target,'atlas.png'),Buffer.from(halfFrames?'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAIElEQVR4nGNgIBIwMjAwMPxnYPhPQBEjE7EmjkyFRAMA4x8CEHLwRskAAAAASUVORK5CYII=':'iVBORw0KGgoAAAANSUhEUgAAABQAAAAKCAYAAAC0VX7mAAAALklEQVR4nGNgoDJgZGBgYPjPwPCfgCJGCOs/XnUMDIyMTNRxFwKMGjgSDKQ6AAAUTgQQenea3AAAAABJRU5ErkJggg==','base64'));
  }
  symlinkSync(join(cache,hash+'-full'),join(cache,'a'.repeat(64)+'-full'),'dir');
  mkdirSync(join(cache,'b'.repeat(64)+'-full'));
  writeFileSync(join(cache,'b'.repeat(64)+'-full','atlas.json'),'{}');
  host=await createLiveServer({port:0,restore:false,root:resolve('dist-demo'),emoteAtlasCache:cache,source:{connect:()=>({close(){}}),emotes:async()=>({emotes:{},complete:true})}});
  const base=host.address;
  const response=await fetch(base+'/api/emote-atlases');
  expect(response.status).toBe(200);
  const body=await response.json() as {assets:{sourceUrl:string;manifest:{halfFrames:boolean};imagePath:string}[]};
  expect(body.assets).toHaveLength(2);
  expect(body.assets.every(a=>a.sourceUrl===url)).toBe(true);
  expect(body.assets.map(a=>a.manifest.halfFrames).sort()).toEqual([false,true]);
  for(const asset of body.assets){
   const image=await fetch(base+asset.imagePath);expect(image.status).toBe(200);expect(image.headers.get('content-type')).toBe('image/png');
   expect((await image.arrayBuffer()).byteLength).toBeGreaterThan(24);
  }
  expect((await fetch(base+'/api/emote-atlases/'+('0'.repeat(64)))).status).toBe(404);
  expect((await fetch(base+'/api/emote-atlases',{headers:{origin:'https://other.invalid'}})).status).toBe(403);
  expect((await fetch(base+'/api/emote-atlases',{method:'POST'})).status).toBe(405);
 }finally{await host?.close();rmSync(dir,{recursive:true,force:true});}
});
