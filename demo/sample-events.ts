import type {SocialSignalV1} from '@myrqyry/chatbus';
import type {AlertKind} from '../src/event-overrides';

/** Explicit synthetic preview data, never a live subscription or follow lookup. */
export function sampleSocialSignal(index:number,kind?:AlertKind,tier?:string):SocialSignalV1 {
  const types=['subscription','raid','follow','gift-subscription','cheer'] as const;
  const names=['Mossy','OrbitFox','CloudCat','PenPlotter','PixelSprout'];
  const type=kind??types[index%types.length]!;
  const username=names[index%names.length]!;
  return {
    schemaVersion:1,producer:'chatbus',
    source:{platform:'twitch',channelName:'preview',origin:'test'},
    event:{type,id:'sample-event-'+index,occurredAtMs:Date.now(),receivedAtMs:Date.now(),...(tier?{tier}:{})},
    actor:{platform:'twitch',username:username.toLowerCase(),displayName:username},
    ...((type==='cheer'||type==='donation'||type==='reward-redemption')?{message:{id:'sample-quote-'+index,text:'Love the new overlays!'}}:{}),
    ...(type==='shoutout'?{shoutout:{direction:'received' as const,channelId:'preview-channel',channelName:username.toLowerCase(),displayName:username},measurements:{count:42}}:type==='ad-break'?{adBreak:{durationSeconds:90,startedAtMs:Date.now(),automatic:true}}:{}),
    ...(type==='raid'?{measurements:{count:42}}
      :type==='gift-subscription'?{measurements:{count:3}}
      :type==='cheer'?{measurements:{bits:150}}:type==='donation'?{measurements:{amount:'10.00',currency:'USD'}}:{}),
  };
}
