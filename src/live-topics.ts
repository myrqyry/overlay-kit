import type {OverlayLiveEvent} from './live';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import type {OverlayEditorView} from './options';
export const LIVE_TOPICS=['chat','cosmetics','signals','moderation'] as const;
export type LiveTopic=typeof LIVE_TOPICS[number];
export function parseLiveTopics(raw:string|null):readonly LiveTopic[]|null {
 if(raw===null)return LIVE_TOPICS;
 if(raw.length>64)return null;
 const parts=raw.split(',');
 return parts.every(p=>LIVE_TOPICS.includes(p as LiveTopic))&&new Set(parts).size===parts.length?parts as LiveTopic[]:null;
}
export function topicsForView(view:OverlayEditorView,localPinsOrMutable=false):readonly LiveTopic[]{
 if(view==='chat')return LIVE_TOPICS;
 if(view==='events'&&!localPinsOrMutable)return ['signals','moderation'];
 return ['chat','signals','moderation'];
}
export function eventTopic(event:OverlayLiveEvent):LiveTopic{
 switch(event.type){
  case 'message':return 'chat';
  case 'identity':case 'badges':return 'cosmetics';
  case 'audience':return 'signals';
  default:return 'moderation';
 }
}
// Chatbus emits both a row and a social projection for ordinary messages.
// Signals-only alert consumers need neither; retain actual event signals.
export function signalTopic(signal:SocialSignalV1):LiveTopic{
 return signal.event?.type==='message'?'chat':'signals';
}
export function acceptsTopic(topics:readonly LiveTopic[]|undefined,topic:LiveTopic):boolean{
 return !topics||topics.includes(topic);
}
