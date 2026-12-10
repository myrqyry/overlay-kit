import type {ViewerSource,ViewerPlatform} from './channel-choice';

/** Match Chatterino12's canonical bridge scope, not provider login semantics. */
export function nativeScope(source:ViewerSource):string|null {
 const name=source.channel.trim();
 if(source.platform==='youtube'){
  if(/^@[a-z0-9._-]{3,30}$/i.test(name))return 'youtube:'+name.toLowerCase();
  return /^(UC[a-zA-Z0-9_-]{22}|[a-zA-Z0-9_-]{11})$/.test(name)?'youtube:'+name:null;
 }
 const channel=name.toLowerCase().replace(source.platform==='tiktok'?/^@/:/^$/,'');
 if(source.platform==='tiktok')return /^[a-z0-9._]{1,24}$/.test(channel)?'tiktok:'+channel:null;
 return (source.platform==='twitch'||source.platform==='kick')&&/^[a-z0-9_-]{1,100}$/.test(channel)?source.platform+':'+channel:null;
}
export function parseNativeScope(key:unknown):ViewerSource|null{
 if(typeof key!=='string')return null;
 const [platform,channel,...extra]=key.split(':');
 if(!platform||!channel||extra.length)return null;
 const source={platform:platform as ViewerPlatform,channel};
 return nativeScope(source)===key?source:null;
}
export const nativePublicOnly=(source:ViewerSource)=>source.platform==='tiktok'||(source.platform==='youtube'&&!/^[a-zA-Z0-9_-]{11}$/.test(source.channel));
