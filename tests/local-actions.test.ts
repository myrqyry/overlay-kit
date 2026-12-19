// @vitest-environment node
import {it,expect} from 'vitest';
import {createLiveServer} from '../server/http';
import {normalizeLocalAction,createPlaybackHolds} from '../src/local-actions';
it('validates exact view, target and action combinations',()=>{
 expect(normalizeLocalAction({view:'events',target:'main',action:'pause'})).toEqual({view:'events',target:'main',action:'pause'});
 expect(normalizeLocalAction({view:'chat',target:'main',action:'pause'})).toBeNull();
 expect(normalizeLocalAction({view:'wall',target:'../main',action:'clear'})).toBeNull();
 expect(normalizeLocalAction({view:'wall',target:'main',action:'test-command',key:'!hype'})).toMatchObject({key:'!hype'});
 expect(normalizeLocalAction({view:'wall',target:'main',action:'test-command',key:'!hype anything'})).toBeNull();
 expect(normalizeLocalAction({view:'events',target:'main',action:'clear',url:'https://invalid'})).toBeNull();
});
it('manual and scene holds cannot release each other, including after clear',()=>{
 let paused=false;
 const holds=createPlaybackHolds({pause(){if(paused)return false;paused=true;return true;},resume(){paused=false;return true;}});
 holds.set('scene',true);holds.set('manual',true);holds.set('scene',false);expect(paused).toBe(true);
 holds.set('scene',true);holds.set('manual',false);expect(paused).toBe(true);
 paused=false;holds.restore();expect(paused).toBe(true);
 holds.set('scene',false);expect(paused).toBe(false);
});
it('delivers only to explicitly subscribed local sources; never stores commands for future sources',async()=>{
 const source={connect(){return {close(){}};},emotes:async()=>({complete:true,emotes:{}})};
 const off=await createLiveServer({port:0,restore:false,source});
 try{expect((await fetch(off.address+'/api/actions/stream?view=events&target=main')).status).toBe(404);}finally{await off.close();}
 const host=await createLiveServer({port:0,restore:false,source,localActions:true});
 const readers:ReadableStreamDefaultReader<Uint8Array>[]=[];
 try{
  const post=(data:unknown,origin?:string,header=true)=>fetch(host.address+'/api/actions',{method:'POST',headers:{'Content-Type':'application/json',...(header?{'X-Overlay-Action':'1'}:{}),...(origin?{Origin:origin}:{})},body:JSON.stringify(data)});
  const action={view:'events',target:'main',action:'pause'};
  expect((await post(action,'https://foreign.invalid')).status).toBe(403);
  expect((await post(action,host.address,false)).status).toBe(403);
  expect((await post(action)).status).toBe(409);
  const connect=async(view:string,target:string)=>{
   const r=await fetch(host.address+'/api/actions/stream?'+new URLSearchParams({view,target}));
   const reader=r.body!.getReader();readers.push(reader);
   expect(new TextDecoder().decode((await reader.read()).value)).toContain('ready');return reader;
  };
  const main=await connect('events','main'),other=await connect('events','other');
  expect(await (await post(action,host.address)).json()).toEqual({delivered:1});
  const packet=JSON.parse(new TextDecoder().decode((await main.read()).value).trim().slice(6));expect(packet).toMatchObject(action);
  expect(await (await post({...action,target:'other',action:'mute'})).json()).toEqual({delivered:1});
  expect(JSON.parse(new TextDecoder().decode((await other.read()).value).trim().slice(6))).toMatchObject({target:'other',action:'mute'});
  await main.cancel();await connect('events','main');
  expect((await post({...action,action:'bogus'})).status).toBe(400);
 }finally{await Promise.all(readers.map(r=>r.cancel()));await host.close();}
});
it('accepts only fixed Playalong visual reactions on wall targets',()=>{
 expect(normalizeLocalAction({view:'wall',target:'main',action:'playalong-reaction',key:'heart'})).toEqual({view:'wall',target:'main',action:'playalong-reaction',key:'heart'});
 expect(normalizeLocalAction({view:'chat',target:'main',action:'playalong-reaction',key:'heart'})).toBeNull();
 expect(normalizeLocalAction({view:'wall',target:'main',action:'playalong-reaction',key:'clear'})).toBeNull();
 expect(normalizeLocalAction({view:'wall',target:'main',action:'playalong-reaction',key:'https://example.org'})).toBeNull();
});
it('exposes GET /api/targets with loopback guards and mirrored target state',async()=>{
 const source={connect(){return {close(){}};},emotes:async()=>({complete:true,emotes:{}})};
 const off=await createLiveServer({port:0,restore:false,source});
 try{expect((await fetch(off.address+'/api/targets')).status).toBe(404);}finally{await off.close();}
 const host=await createLiveServer({port:0,restore:false,source,localActions:true});
 const readers:ReadableStreamDefaultReader<Uint8Array>[]=[];
 try{
  expect((await fetch(host.address+'/api/targets',{headers:{Origin:'https://foreign.invalid'}})).status).toBe(403);
  expect((await fetch(host.address+'/api/targets',{method:'POST'})).status).toBe(405);
  expect(await (await fetch(host.address+'/api/targets')).json()).toEqual({targets:[]});
  const connect=async(view:string,target:string)=>{
   const r=await fetch(host.address+'/api/actions/stream?'+new URLSearchParams({view,target}));
   const reader=r.body!.getReader();readers.push(reader);
   expect(new TextDecoder().decode((await reader.read()).value)).toContain('ready');return reader;
  };
  const post=(data:unknown)=>fetch(host.address+'/api/actions',{method:'POST',headers:{'Content-Type':'application/json','X-Overlay-Action':'1',Origin:host.address},body:JSON.stringify(data)});
  const main=await connect('events','main');
  await connect('events','other');
  expect((await post({view:'events',target:'main',action:'pause'})).status).toBe(200);
  expect((await post({view:'events',target:'main',action:'mute'})).status).toBe(200);
  const afterPause=await (await fetch(host.address+'/api/targets')).json() as {targets:Array<Record<string,unknown>>};
  expect(afterPause.targets).toHaveLength(2);
  expect(afterPause.targets.find(t=>t.target==='main')).toMatchObject({view:'events',target:'main',connections:1,paused:true,muted:true,lastAction:'mute'});
  expect(afterPause.targets.find(t=>t.target==='other')).toMatchObject({view:'events',target:'other',connections:1,paused:false,muted:false,lastAction:null});
  expect((await post({view:'events',target:'main',action:'resume'})).status).toBe(200);
  expect((await post({view:'events',target:'main',action:'unmute'})).status).toBe(200);
  const afterResume=await (await fetch(host.address+'/api/targets')).json() as {targets:Array<Record<string,unknown>>};
  expect(afterResume.targets.find(t=>t.target==='main')).toMatchObject({paused:false,muted:false,lastAction:'unmute'});
  await main.cancel();
  await new Promise(r=>setTimeout(r,20));
  const afterClose=await (await fetch(host.address+'/api/targets')).json() as {targets:Array<Record<string,unknown>>};
  expect(afterClose.targets.map(t=>t.target)).toEqual(['other']);
 }finally{await Promise.all(readers.map(r=>r.cancel()));await host.close();}
});
