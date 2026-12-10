import {createAvatarCelebrationGate,type AvatarCelebrationKind} from './avatar-celebrations'
import type {OverlayLiveEvent} from './live'
import type {SocialSignalV1} from '@myrqyry/chatbus'
export type Reaction = 'chat'|'emote'|AvatarCelebrationKind
export type Choice = {id:string;name:string;duration?:number;looping?:boolean}
/** No text instructions, queue or additional transport. Social events take priority. */
export function createPortableReactionGate(now=()=>performance.now()){
 const celebration=createAvatarCelebrationGate(now)
 const seen=new Set<string>()
 let last=-Infinity,blockedUntil=-Infinity
 return {
  message(event:OverlayLiveEvent):Reaction|null{
   if(event.type!=='message'||event.replay||!event.message||typeof event.message.id!=='string'||!event.message.id||event.message.id.length>512||!Array.isArray(event.message.parts))return null
   const id=event.message.id
   if(seen.has(id))return null
   if(seen.size>=512)seen.delete(seen.values().next().value!)
   seen.add(id)
   const t=now()
   if(!Number.isFinite(t)||t-last<2400||t<blockedUntil)return null
   last=t
   return event.message.parts.some(p=>p?.type==='emote')?'emote':'chat'
  },
  hold(durationMs:number){if(Number.isFinite(durationMs))blockedUntil=Math.max(blockedUntil,now()+Math.max(0,Math.min(4000,durationMs)))},
  signal(signal:SocialSignalV1):Reaction|null{
   const kind=celebration.accept(signal)
   if(kind)last=now()
   return kind
  },
 }
}
const names:Record<Reaction,{motion:string[];expression:string[]}>={
 chat:{motion:['Nod'],expression:['Smile']},
 emote:{motion:['Bounce','Jump','Nod'],expression:['Smile','Surprised']},
 raid:{motion:['Wave','Greet','Nod'],expression:['Surprised','Smile']},
 subscription:{motion:['Bow','Nod'],expression:['Smile']},
 cheer:{motion:['Jump','Cheer','Nod'],expression:['Smile']},
 'hype-train':{motion:['Dance','Cheer','Nod'],expression:['Surprised','Smile']},
}
export function resolveReaction(kind:Reaction,clips:readonly Choice[],expressions:readonly Choice[]){
 const find=(values:readonly Choice[],options:string[])=>options.map(name=>values.find(x=>x.name.toLowerCase()===name.toLowerCase()||x.id.toLowerCase()===name.toLowerCase())?.id).find(Boolean)??null
 const motion=find(clips,names[kind].motion)
 const duration=clips.find(x=>x.id===motion)?.duration??0
 const durationMs=Number.isFinite(duration)?Math.round(Math.max(1800,Math.min(4000,duration*1000+250))):1800
 return {motion,expression:find(expressions,names[kind].expression),mouth:0,gaze:[0,0],durationMs}
}
