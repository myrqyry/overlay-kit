/** Explicitly configured single-app host. No provisioning from sign-in alone. */
import {lstatSync,readFileSync,writeFileSync,renameSync,unlinkSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {getKickAppAccessToken,KICK_OFFICIAL_EVENTS,type KickOfficialEventType,type KickTransportBinding} from '@myrqyry/chatbus';
import {reconcileKickWebhookSubscriptions,removeKickWebhookSubscriptions,type KickSubscriptionRegistry} from '@myrqyry/chatbus/server';
import type {KickOAuthClient} from './kick-client';

type Owned={broadcasterId:string;id:string};
export type KickSubscriptionHostStatus={state:'idle'|'reconciling'|'registered'|'partial'|'unavailable'|'cleanup-pending';registered:KickOfficialEventType[];owned:number;missing:KickOfficialEventType[]};
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[-A-Za-z0-9_]{1,128}$/.test(v);
const validOwner=(v:unknown):v is string=>typeof v==='string'&&/^[1-9][0-9]{0,15}$/.test(v)&&Number.isSafeInteger(Number(v));
export function createKickSubscriptionHost(options:{
 client:KickOAuthClient;file:string;registry:KickSubscriptionRegistry;events:readonly KickOfficialEventType[];fetcher?:typeof fetch;
}){
 const file=resolve(options.file),parent=lstatSync(dirname(file)),uid=process.getuid?.();
 if(!parent.isDirectory()||(parent.mode&0o077)!==0||(uid!==undefined&&parent.uid!==uid))throw Error('Kick subscription ownership requires a private directory');
 const events=[...new Set(options.events)];
 if(!events.length||events.some(e=>!KICK_OFFICIAL_EVENTS.includes(e)))throw Error('Invalid Kick event inventory');
 let owned:Owned[]=[];
 try{
  const info=lstatSync(file);
  if(!info.isFile()||(info.mode&0o077)!==0||(uid!==undefined&&info.uid!==uid)||info.size>65536)throw Error('Invalid Kick subscription ownership file');
  const data=JSON.parse(readFileSync(file,'utf8'));
  if(data.appId!==options.client.clientId||!Array.isArray(data.owned)||data.owned.length>1000||data.owned.some((r:Owned)=>!r||!validOwner(r.broadcasterId)||!validId(r.id)))throw Error('Invalid Kick subscription ownership data');
  owned=data.owned;
 }catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
 const persist=(next:Owned[])=>{
  if(next.length>1000)throw Error('Kick subscription ownership capacity exceeded');
  const tmp=file+'.'+randomUUID()+'.tmp';
  try{writeFileSync(tmp,JSON.stringify({appId:options.client.clientId,owned:next}),{mode:0o600,flag:'wx'});renameSync(tmp,file);}
  finally{try{unlinkSync(tmp);}catch{/* already renamed or not created */}}
  owned=next;
 };
 let current:KickTransportBinding|undefined;
 let generation=0,closed=false,queue=Promise.resolve();
 let state:KickSubscriptionHostStatus['state']='idle',registered:KickOfficialEventType[]=[];
 const clear=()=>{
  generation++;
  if(current)options.registry.replaceBroadcaster(current.broadcasterId,[]);
  current=undefined;registered=[];state='idle';
 };
 const enqueue=(fn:()=>Promise<void>)=>{
  const result=queue.then(fn);queue=result.catch(()=>{});return result;
 };
 const appToken=async()=> (await getKickAppAccessToken({...options.client,fetcher:options.fetcher,signal:AbortSignal.timeout(10000)})).accessToken;
 const attach=(binding:KickTransportBinding|undefined,granted:boolean)=>{
  if(closed)return Promise.resolve();
  if(!binding||!granted){clear();return Promise.resolve();}
  const same=current?.broadcasterId===binding.broadcasterId&&current.channelName===binding.channelName&&current.nativeChannelId===binding.nativeChannelId;
  if(same)generation++;else clear();
  if(!validOwner(binding.broadcasterId))throw Error('Invalid verified Kick broadcaster');
  current={...binding};const attempt=generation;state='reconciling';
  return enqueue(async()=>{
   if(attempt!==generation)return;
   try{
    const token=await appToken();
    if(attempt!==generation)return;
    const result=await reconcileKickWebhookSubscriptions({appAccessToken:token,broadcasterId:binding.broadcasterId,events,fetcher:options.fetcher});
    // Record receipts even if sign-out raced with provider registration.
    const next=[...owned]; // Keep receipts for events outside the current desired inventory.
    for(const row of result.created)if(!next.some(r=>r.id===row.id))next.push({broadcasterId:row.broadcasterId,id:row.id});
    persist(next);
    if(attempt!==generation)return;
    options.registry.replaceBroadcaster(binding.broadcasterId,result.active);
    registered=events.filter(e=>result.active.some(r=>r.type===e));
    state=result.missing.length?'partial':'registered';
   }catch{if(attempt===generation){options.registry.replaceBroadcaster(binding.broadcasterId,[]);registered=[];state='unavailable';}}
  });
 };
 return {
  attach,
  status():KickSubscriptionHostStatus{return {state,registered:[...registered],owned:owned.length,missing:events.filter(e=>!registered.includes(e))};},
  disconnect(){
   const binding=current;clear();
   const attempt=generation;
   return enqueue(async()=>{
    if(!binding)return;
    try{
     const ids=owned.filter(r=>r.broadcasterId===binding.broadcasterId).map(r=>r.id);
     if(!ids.length)return;
     const token=await appToken();
     for(let offset=0;offset<ids.length;offset+=100){
      const result=await removeKickWebhookSubscriptions({appAccessToken:token,broadcasterId:binding.broadcasterId,ids:ids.slice(offset,offset+100),fetcher:options.fetcher});
      const gone=new Set([...result.removed,...result.notOwned]);
      persist(owned.filter(r=>r.broadcasterId!==binding.broadcasterId||!gone.has(r.id)));
      if(result.remaining.length&&attempt===generation)state='cleanup-pending';
     }
    }catch{if(attempt===generation)state='cleanup-pending';}
   });
  },
  close(){closed=true;clear();return queue;}
 };
}
