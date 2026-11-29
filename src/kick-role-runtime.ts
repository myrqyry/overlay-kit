import {sanitizeKickRoleBody,type KickRoleBodies} from '@myrqyry/chatbus/kick-artwork';

const ROLE_KEYS=['moderator','verified','gift-1','gift-25'] as const;
export function validateKickRoles(value:unknown):KickRoleBodies{
  const out:KickRoleBodies={};
  if(!value||typeof value!=='object'||Array.isArray(value))return out;
  const record=value as Record<string,unknown>;
  for(const key of ROLE_KEYS){
    const body=sanitizeKickRoleBody(record[key]);
    if(body)out[key]=body;
  }
  return out;
}
const ENDPOINT='https://overlaykit.vercel.app/api/kick-roles';
const MAX_BYTES=32768;

/** Shared by direct browser sessions and SharedWorker sessions. Public,
 * channel-independent data only; do not send account state or chat identity. */
export function createBrowserKickRoleLoader(fetcher:typeof fetch=fetch,now=Date.now){
  let cached:KickRoleBodies={},expires=0,pending:Promise<KickRoleBodies>|undefined;
  async function read():Promise<KickRoleBodies>{
    const response=await fetcher(ENDPOINT,{credentials:'omit',redirect:'error',
      headers:{Accept:'application/json'},signal:AbortSignal.timeout(22000)});
    if(!response.ok||!response.body||Number(response.headers.get('content-length'))>MAX_BYTES){
      await response.body?.cancel().catch(()=>{});throw Error('Kick role artwork unavailable');
    }
    const reader=response.body.getReader(),decoder=new TextDecoder();
    let size=0,text='';
    try{
      while(true){
        const {done,value}=await reader.read();if(done)break;
        size+=value.byteLength;if(size>MAX_BYTES)throw Error('Kick artwork response too large');
        text+=decoder.decode(value,{stream:true});
      }
      text+=decoder.decode();
    }finally{await reader.cancel().catch(()=>{});}
    const data=JSON.parse(text);
    if(data?.schema!==1)throw Error('Unsupported role artwork schema');
    return validateKickRoles(data.roles);
  }
  return function load(_channel:string):Promise<KickRoleBodies>{
    if(pending)return pending;
    if(now()<expires)return Promise.resolve(cached);
    pending=read().then(roles=>{
      cached=roles;expires=now()+(Object.keys(roles).length===4?6*3600000:10*60000);return cached;
    },()=>{expires=now()+5*60000;return cached;}).finally(()=>{pending=undefined;});
    return pending;
  };
}
export const loadBrowserKickRoles=createBrowserKickRoleLoader();
