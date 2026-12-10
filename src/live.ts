import type {AudienceEnvelope} from './audience-envelope';
import {projectInlineParts,type RichSocialSignal} from './event-inline-evidence';
/** Lossless-enough presentation projection from the *real* Chatbus event contract.
 * No raw wire payloads, platform auth, or transport behavior escape this seam. */
import { toSocialSignal, type ChatEvent } from '@myrqyry/chatbus';
import { fromChatbus, type DisplayMessage, type DisplayBadge, type DisplayNamePaint } from './chatbus';

export type OverlayLiveEvent =
  | { type: 'audience'; envelope:AudienceEnvelope }
  | { type: 'message'; message: DisplayMessage; replay?:true }
  | { type: 'badges'; messageId:string; badges:DisplayBadge[] }
  | { type: 'identity'; messageId:string; badges?:DisplayBadge[]; namePaint?:DisplayNamePaint|null }
  | { type: 'delete'; messageId: string }
  | { type: 'clear'; sourceId?:string }
  | { type: 'user-clear'; sourceId?:string; userId?: string; username?: string };

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
export function fromChatbusEvent(event: ChatEvent): OverlayLiveEvent | null {
  if (event.type === 'message-delete') {
    const messageId = record(event.data)?.messageId;
    return typeof messageId === 'string' && messageId
      ? { type: 'delete', messageId } : null;
  }
  if (event.type === 'user-timeout' || event.type === 'user-ban') {
    const user = event.user;
    if (!user?.id && !user?.username) return null;
    return { type: 'user-clear',
      ...(user.id ? { userId: user.id } : {}),
      ...(user.username ? { username: user.username } : {}),
    };
  }
  if (event.type === 'system') {
    const data = record(event.data);
    if (data?.kind === 'chat-clear') return { type: 'clear' };
    if (data?.kind === 'chat-clear-user') {
      const userId=event.user?.id??(typeof data.targetUserId==='string'?data.targetUserId:undefined);
      const username=event.user?.username??(typeof data.targetUsername==='string'?data.targetUsername:undefined);
      if(userId||username)return {type:'user-clear',...(userId?{userId}:{}),...(username?{username}:{})};
    }
  }
  if (!event.message || !['message', 'cheer', 'subscription'].includes(event.type)) return null;
  const message = event.message;
  // A notification without a meaningful body shouldn't create a blank chat item.
  if (!message.fragments?.length && !message.text) return null;
  return { type: 'message', message: fromChatbus(message) };
}

/** Chatbus's existing stable social-signal contract for future alerts/widgets.
 * Deliberately distinct from chat rows and moderation commands. */
export function fromChatbusSignal(event:ChatEvent,receivedAtMs=Date.now()):
  {type:'signal';signal:RichSocialSignal} {
  const signal:RichSocialSignal=toSocialSignal(event,{receivedAtMs});
  if(event.message&&event.message.platform===event.platform&&(!event.channelName||!event.message.channelName||(event.platform==='youtube'?event.channelName===event.message.channelName:event.channelName.toLowerCase()===event.message.channelName.toLowerCase()))){
    if(['subscription','gift-subscription','raid','cheer','donation','reward-redemption','follow','shoutout','ad-break'].includes(event.type)){
      const parts=projectInlineParts(event.message,signal.message?.text??'',240);
      if(parts)signal.quoteParts=parts;
    }
    if(signal.pin?.phase==='set'&&signal.pin.messageId===event.message.id&&signal.pin.username?.toLowerCase()===event.message.user.username.toLowerCase()&&signal.pin.text){
      const parts=projectInlineParts(event.message,signal.pin.text,500);if(parts)signal.pinParts=parts;
    }
  }
  return {type:'signal',signal};
}
