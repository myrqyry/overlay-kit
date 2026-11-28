// @vitest-environment node
import {describe,it,expect,vi} from 'vitest';
import {mkdtempSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createKickSubscriptionRegistry} from '@myrqyry/chatbus/server';
import {createKickSubscriptionHost} from '../server/kick-subscription-host';
const binding={channelName:'garden',broadcasterId:'1',nativeChannelId:'20'};
const row=(id:string,event:string)=>({id,event,version:1,method:'webhook',broadcaster_user_id:1});
function fixture(){
 const rows=[row('existing','channel.followed')];
 const calls:string[]=[];
 const fetcher=vi.fn<typeof fetch>(async(input,init)=>{
  const u=new URL(String(input)),method=init?.method??'GET';
  calls.push(method+' '+u.pathname);
  if(u.hostname==='id.kick.com')return Response.json({access_token:'app-token',expires_in:3600});
  if(method==='GET')return Response.json({data:rows});
  if(method==='POST'){
   rows.push(row('created','kicks.gifted'));
   return Response.json({data:[{name:'kicks.gifted',version:1,subscription_id:'created'}]});
  }
  if(method==='DELETE'){
   expect(u.searchParams.getAll('id')).toEqual(['created']);
   rows.splice(rows.findIndex(r=>r.id==='created'),1);
   return new Response(null,{status:204});
  }
  throw Error('unexpected');
 });
 return {rows,calls,fetcher};
}
describe('Kick host subscription lifecycle',()=>{
 it('uses verified inventory, persists only creation ownership, cleans only owned IDs after restart',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'kick-subscription-host-')),file=join(dir,'owned.json');
  const f=fixture(),registry=createKickSubscriptionRegistry();
  const options={client:{clientId:'fixture',clientSecret:'secret'},file,registry,events:['channel.followed','kicks.gifted'] as const,fetcher:f.fetcher};
  try{
   const host=createKickSubscriptionHost(options);
   await host.attach(binding,true);
   expect(host.status()).toMatchObject({state:'registered',registered:['channel.followed','kicks.gifted'],owned:1});
   expect(registry.resolve('existing')).toBeDefined();
   expect(registry.resolve('created')).toBeDefined();
   expect(statSync(file).mode&0o777).toBe(0o600);
   await host.close();expect(registry.resolve('created')).toBeUndefined();
   const restored=createKickSubscriptionHost(options);
   await restored.attach(binding,true);
   await restored.disconnect();
   expect(f.rows.map(r=>r.id)).toEqual(['existing']);
   expect(registry.resolve('existing')).toBeUndefined();
   expect(restored.status().state).toBe('idle');
   await restored.close();
  }finally{rmSync(dir,{recursive:true,force:true});}
 });
 it('never provisions without permission, and removes registry access immediately on disconnect',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'kick-subscription-host-')),f=fixture(),registry=createKickSubscriptionRegistry();
  try{
   const host=createKickSubscriptionHost({client:{clientId:'fixture',clientSecret:'secret'},file:join(dir,'owned.json'),registry,events:['channel.followed','kicks.gifted'],fetcher:f.fetcher});
   await host.attach(binding,false);expect(f.calls).toHaveLength(0);
   await host.attach(binding,true);
   const pending=host.disconnect();expect(registry.resolve('created')).toBeUndefined();
   await pending;expect(f.rows.map(r=>r.id)).toEqual(['existing']);
   await host.close();
  }finally{rmSync(dir,{recursive:true,force:true});}
 });
});
