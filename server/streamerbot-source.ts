/** Explicit local-only source selection. Never imported by hosted/browser entries. */
import {connectStreamerbot} from '@myrqyry/chatbus/streamerbot';
import {matchesStreamerbotRoom,parseCompanionStreamerbotConfig,validateCompanionStreamerbotConfig,type CompanionStreamerbotConfig} from '../vendor/chatbus/src/companion/streamerbot-config';
import type {LiveSource} from '../src/shared/live-hub';

export type {CompanionStreamerbotConfig};
export const readLocalStreamerbotConfig=(env:NodeJS.ProcessEnv=process.env)=>
  parseCompanionStreamerbotConfig(env.OVERLAY_STREAMERBOT_CONFIG);

export function createLocalStreamerbotSource(base:LiveSource,config:CompanionStreamerbotConfig){
  const selected=validateCompanionStreamerbotConfig(config);
  const platform=selected.platform??'twitch';
  const target=selected.platform==='youtube'?selected.videoId:selected.channelName;
  const source:LiveSource={
    connect(input){
      if(!matchesStreamerbotRoom(selected,input.platform??'twitch',input.channel))return base.connect(input);
      return connectStreamerbot({...selected,
        onEvent:event=>{if(event.origin==='live')input.onEvent(event);},
        onStateChange:input.onStateChange,onError:input.onError,
        emotes:input.getEmotes(),
      });
    },
    emotes:(channel,platform)=>base.emotes(channel,platform),
  };
  return {source,room:{platform,target}};
}
