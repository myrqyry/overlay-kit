import type {DisplayMessage} from './chatbus';

const handle=(value:unknown):string|undefined=>{
  if(typeof value!=='string')return;
  const normalized=value.trim().replace(/^@/,'').toLowerCase();
  return /^[a-z0-9_.-]{1,64}$/.test(normalized)?normalized:undefined;
};
/** Priority is presentation-only, never authorization. Require normalized
 * role/trait evidence or a mention of this message's own channel handle. */
export function isPriorityChatMessage(message:DisplayMessage):boolean{
  if(message.reply||message.traits?.highlighted===true||
    (typeof message.traits?.customRewardId==='string'&&message.traits.customRewardId.trim()))return true;
  if(Array.isArray(message.user.roles)&&message.user.roles.some(role=>typeof role==='string'&&
    ['broadcaster','owner','streamer','moderator','mod'].includes(role.toLowerCase())))return true;
  if(message.parts.some(part=>part.type==='emote'&&typeof part.bits==='number'&&Number.isSafeInteger(part.bits)&&part.bits>0))return true;
  const channel=handle(message.channelName);
  if(!channel)return false;
  return message.parts.some(part=>{
    if(part.type==='mention')return handle(part.username??part.text)===channel;
    if(part.type!=='text')return false;
    // IRC and other plain-text transports may not tokenize mentions. Do not
    // match substrings of longer usernames or email addresses.
    for(const match of part.text.matchAll(/(?:^|[^a-z0-9_.@-])@([a-z0-9_.-]{1,64})(?![a-z0-9_.-])/gi)){
      if(handle(match[1])===channel)return true;
    }
    return false;
  });
}
const normalizeRate=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?Math.max(0,Math.min(30,Math.round(value))):0;
/** A one-slot, no-backlog sampler. Quiet traffic passes immediately; ordinary
 * bursts cannot accumulate credits or deferred messages. */
export function createChatPacer(initialRate=0,now:()=>number=()=>performance.now()){
  let rate=normalizeRate(initialRate),last:number|undefined;
  return {
    accept(message:DisplayMessage,priority=false){
      if(rate===0||priority||isPriorityChatMessage(message))return true;
      const time=now();
      if(!Number.isFinite(time))return false;
      if(last!==undefined&&time>=last&&time-last<1000/rate)return false;
      last=time;
      return true;
    },
    configure(value:number){const next=normalizeRate(value);if(next!==rate){rate=next;last=undefined;}},
    clear(){last=undefined;},
  };
}
