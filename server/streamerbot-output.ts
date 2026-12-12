import type {CompatibilityOptions} from '@myrqyry/chatbus/streamerbot-server';

export function readLocalStreamerbotOutput(env:NodeJS.ProcessEnv=process.env):CompatibilityOptions|undefined {
 const raw=env.OVERLAY_STREAMERBOT_OUTPUT;
 if(raw===undefined)return undefined;
 try{
  if(raw.length>16384)throw Error();
  const value=JSON.parse(raw);
  if(!value||typeof value!=='object'||Array.isArray(value)||
      (value.room?.platform!==undefined&&value.room.platform!=='twitch'&&value.room.platform!=='kick'&&value.room.platform!=='youtube')||
      (value.room?.platform==='youtube'?(typeof value.room.videoId!=='string'||! /^[A-Za-z0-9_-]{11}$/.test(value.room.videoId)||! /^UC[A-Za-z0-9_-]{22}$/.test(value.room.channelId)):value.room?.videoId!==undefined)||
      typeof value.room?.channelName!=='string'||typeof value.room?.channelId!=='string'||
      typeof value.password!=='string'||
      (value.payloadSchema!==undefined&&value.payloadSchema!=='modern'&&value.payloadSchema!=='legacy-twitch')||
      (value.payloadSchema==='legacy-twitch'&&value.room.platform!==undefined&&value.room.platform!=='twitch')||
      (value.port!==undefined&&(!Number.isInteger(value.port)||value.port<1024||value.port>65535))||
      (value.origins!==undefined&&(!Array.isArray(value.origins)||value.origins.some((origin:unknown)=>typeof origin!=='string'))))throw Error();
  return {room:{...(value.room.platform===undefined?{}:{platform:value.room.platform}),channelName:value.room.channelName,channelId:value.room.channelId,...(value.room.platform==='youtube'?{videoId:value.room.videoId}:{})},password:value.password,
   port:value.port,origins:value.origins,payloadSchema:value.payloadSchema};
 }catch{throw Error('Invalid OVERLAY_STREAMERBOT_OUTPUT configuration');}
}
