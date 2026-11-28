/** Local private client credentials, never exposed to browser sources. */
import {homedir} from 'node:os';
import {resolve} from 'node:path';
import {readPrivateOAuthClient,type KickOAuthClient} from './kick-client';
const defaultFile=()=>resolve(homedir(),'.config/chatbus/twitch-app.json');
export function readTwitchClientConfig(file=defaultFile()):KickOAuthClient|undefined{
 return readPrivateOAuthClient(file);
}
export function resolveTwitchClientConfig(env:NodeJS.ProcessEnv=process.env,file=defaultFile()):KickOAuthClient|undefined{
 const clientId=env.OVERLAY_TWITCH_CLIENT_ID,clientSecret=env.OVERLAY_TWITCH_CLIENT_SECRET;
 // Never pair an explicitly overridden ID with an unrelated stored secret.
 if(clientId!==undefined||clientSecret!==undefined){
  return clientId?.trim()&&clientSecret?.trim()?{clientId:clientId.trim(),clientSecret:clientSecret.trim()}:undefined;
 }
 return readTwitchClientConfig(file);
}
