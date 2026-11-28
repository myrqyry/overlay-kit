import type {KickTransportBinding} from '@myrqyry/chatbus';
export type KickIdentityStatus={state:'disconnected'|'unverified'|'verified'|'unavailable';eventsGranted:boolean;channelName?:string};
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const numericId=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0?String(v):undefined;
const slug=(v:unknown)=>typeof v==='string'&&/^[a-z0-9_-]{1,40}$/i.test(v)?v.toLowerCase():undefined;
/** Uses the current user token with no caller-supplied user/channel query. */
export async function verifyKickAccountIdentity(options:{accessToken:string;fetcher?:typeof fetch;signal?:AbortSignal}):Promise<KickTransportBinding>{
 const fetcher=options.fetcher??fetch;
 const signal=options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000);
 const get=async(url:string,authenticated:boolean)=>{
  const res=await fetcher(url,{method:'GET',headers:{Accept:'application/json',...(authenticated?{Authorization:'Bearer '+options.accessToken}:{})},redirect:'error',signal});
  if(!res.ok)throw Error('Kick account identity unavailable');
  return record(await res.json());
 };
 const one=(result:Record<string,unknown>)=>{
  if(!Array.isArray(result.data)||result.data.length!==1)throw Error('Ambiguous Kick account identity');
  return record(result.data[0]);
 };
 if(!options.accessToken.trim())throw Error('Kick user authorization required');
 const [users,channels]=await Promise.all([get('https://api.kick.com/public/v1/users',true),get('https://api.kick.com/public/v1/channels',true)]);
 const user=one(users),channel=one(channels),broadcasterId=numericId(user.user_id),channelName=slug(channel.slug);
 if(!broadcasterId||numericId(channel.broadcaster_user_id)!==broadcasterId||!channelName)throw Error('Kick account/channel identity mismatch');
 const native=await get('https://kick.com/api/v2/channels/'+encodeURIComponent(channelName),false);
 const nativeChannelId=numericId(native.id),nativeOwner=numericId(native.user_id),nestedOwner=record(native.user).id;
 if(!nativeChannelId||nativeOwner!==broadcasterId||slug(native.slug)!==channelName||(nestedOwner!==undefined&&numericId(nestedOwner)!==broadcasterId))throw Error('Kick native channel owner mismatch');
 return {channelName,broadcasterId,nativeChannelId};
}
