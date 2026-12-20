import {fetchGlobalSevenTv,fetchKickChannelSevenTv,mergeCandidates,resolveKickChannel,type ProviderStatus} from '@myrqyry/chatbus';

/** 7TV's Kick connection endpoint expects the broadcaster user ID, not
 * the Kick channel or chatroom ID. Preserve the successful global catalog
 * even if channel resolution fails. */
export async function loadKickEmoteCatalog(channel:string){
 const global=fetchGlobalSevenTv();
 const scoped=resolveKickChannel(channel).then(resolved=>resolved.userId
   ?fetchKickChannelSevenTv(resolved.userId)
   :{candidates:[],status:{provider:'7tv',scope:'channel',ok:false,count:0} as ProviderStatus},
   ()=>({candidates:[],status:{provider:'7tv',scope:'channel',ok:false,count:0} as ProviderStatus}));
 const results=await Promise.all([global,scoped]);
 const providers=results.map(result=>result.status);
 return {emotes:mergeCandidates(results.flatMap(result=>result.candidates)),providers,complete:providers.every(status=>status.ok)};
}
