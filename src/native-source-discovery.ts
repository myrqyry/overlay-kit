import {readChatterinoEndpoint} from './chatterino-source';
import type {ViewerSource} from './channel-choice';
import type {WireLiveStatus} from './live-client';

export type ChatProviderPreference='auto'|'chatbus'|'chatterino';
export const providerPreference=(v:unknown):ChatProviderPreference=>v==='chatbus'||v==='chatterino'?v:'auto';
export const discoveryOrigin=(origin:string)=>['https://myrqyry.github.io','http://127.0.0.1:5219','http://localhost:5219'].includes(origin);
const scope=(source:ViewerSource)=>source.platform+':'+source.channel.toLowerCase();
const nativePlatform=(source:ViewerSource)=>['twitch','kick'].includes(source.platform)&&/^[a-z0-9_-]{1,100}$/.test(source.channel.toLowerCase());
export type ChatterinoCatalog={channels:ViewerSource[];catalogEnabled:boolean};
export async function discoverChatterinoCatalog(fetcher:typeof fetch=fetch,port=5220):Promise<ChatterinoCatalog|null>{
 if(!Number.isInteger(port)||port<1024||port>65535)return null;
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),1800);
 try{
  const response=await fetcher('http://127.0.0.1:'+port+'/discover',{credentials:'omit',redirect:'error',cache:'no-store',signal:abort.signal,referrerPolicy:'no-referrer'});
  if(!response.ok)return null;
  const body=await response.text();if(body.length>8192)return null;
  const value=JSON.parse(body);
  if(value?.service!=='chatterino7-v1'||value.version!==1||value.transport!=='sse'||value.readOnly!==true||
     typeof value.catalogEnabled!=='boolean'||!Array.isArray(value.channels)||value.channels.length>32||
     (!value.catalogEnabled&&value.channels.length))return null;
  const channels:ViewerSource[]=[],seen=new Set<string>();
  for(const key of value.channels){
   if(typeof key!=='string'||!/^(twitch|kick):[a-z0-9_-]{1,100}$/.test(key)||seen.has(key))return null;
   const [platform,channel]=key.split(':') as ['twitch'|'kick',string];seen.add(key);channels.push({platform,channel});
  }
  return {channels,catalogEnabled:value.catalogEnabled};
 }catch{return null;}finally{clearTimeout(timer);}
}
export async function discoverChatterino(source:ViewerSource,portable=false,fetcher:typeof fetch=fetch,port=5220):Promise<string|null>{
 if(!nativePlatform(source)||!Number.isInteger(port)||port<1024||port>65535)return null;
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),1800);
 try{
  const url=new URL('http://127.0.0.1:'+port+'/discover');url.searchParams.set('channel',scope(source));
  if(portable)url.searchParams.set('portable','1');
  const result=await fetcher(url.href,{credentials:'omit',redirect:'error',cache:'no-store',signal:abort.signal,referrerPolicy:'no-referrer'});
  if(!result.ok)return null;
  const body=await result.text();if(body.length>2048)return null;
  const value=JSON.parse(body);
  if(value?.service!=='chatterino7-v1'||value.version!==1||value.channel!==scope(source)||value.transport!=='sse'||value.readOnly!==true||typeof value.endpoint!=='string')return null;
  const endpoint=readChatterinoEndpoint('#chatterino='+encodeURIComponent(value.endpoint));
  return endpoint&&Number(new URL(endpoint).port)===port?endpoint:null;
 }catch{return null;}finally{clearTimeout(timer);}
}
export function readPortableGrants(params:URLSearchParams,source:ViewerSource):string|null{
 if(!nativePlatform(source))return null;
 const grants=params.getAll('nativeLocal');if(grants.length>32)return null;
 let match:string|null=null;
 for(const grant of grants){
  if(grant.length>512)return null;
  try{
   const value=JSON.parse(grant);if(value?.channel!==scope(source))continue;
   if(match||typeof value.endpoint!=='string')return null;
   match=readChatterinoEndpoint('#chatterino='+encodeURIComponent(value.endpoint))??null;
   if(!match)return null;
  }catch{return null;}
 }
 return match;
}
type Handle={dispose():void};
type Report=(status:WireLiveStatus)=>void;
/** Own exactly one active transport. Native failures get a bounded grace
 * period; auto fallback closes SSE before starting Chatbus. Reopening the
 * source probes again; no silent parallel provider connections. */
export function connectDiscoveredSource(source:ViewerSource,discover:()=>Promise<string|null>,
 openNative:(endpoint:string,status:Report)=>Handle,openDirect:()=>Handle,
 report?:Report,preference:ChatProviderPreference='auto'):Handle{
 let closed=false,fallback=false,handle:Handle|undefined,timer:ReturnType<typeof setTimeout>|undefined;
 const clear=()=>{if(timer!==undefined){clearTimeout(timer);timer=undefined;}};
 const state=(state:WireLiveStatus['state'],error:string|null)=>report?.({platform:source.platform,channel:source.channel,state,emotes:'idle',badges:'idle',error,provider:'chatterino'});
 const useDirect=()=>{
  if(closed||fallback)return;clear();fallback=true;handle?.dispose();handle=undefined;
  if(preference==='chatterino'){state('error','Native Chatterino feed unavailable; check sharing and browser permissions');return;}
  handle=openDirect();
 };
 report?.({platform:source.platform,channel:source.channel,state:'connecting',emotes:'idle',badges:'idle',error:null});
 void discover().then(endpoint=>{
  if(closed||fallback)return;
  if(!endpoint){useDirect();return;}
  timer=setTimeout(useDirect,3000);
  try{
   const native=openNative(endpoint,status=>{
    if(closed||fallback)return;
    report?.({...status,provider:'chatterino'});
    if(status.state==='connected')clear();
    else if((status.state==='reconnecting'||status.state==='error'||status.state==='disconnected')&&timer===undefined)
     timer=setTimeout(useDirect,5000);
   });
   if(closed||fallback)native.dispose();else handle=native;
  }catch{useDirect();}
 }).catch(useDirect);
 return {dispose(){closed=true;clear();handle?.dispose();handle=undefined;}};
}
