import {expect,it} from 'vitest'
import {createPortableReactionGate, resolveReaction} from '../src/portable-character-reactions'
import type {OverlayLiveEvent} from '../src/live'
import type {SocialSignalV1} from '@myrqyry/chatbus'
const msg=(id:string,replay=false):OverlayLiveEvent=>({type:'message',...(replay?{replay:true}:{}),message:{id,timestamp:1,user:{name:'Viewer',badges:[]},parts:[{type:'text',text:'hi'}]}})
const sub=(id:string,origin:'live'|'test'|'replay'='live'):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'test',origin},event:{type:'subscription',id,occurredAtMs:1,receivedAtMs:1}})
it('ignores replay, duplicate and burst messages, while social events can interrupt chat',()=>{
 let now=0;const gate=createPortableReactionGate(()=>now)
 expect(gate.message(msg('r',true))).toBeNull()
 expect(gate.message(msg('1'))).toBe('chat')
 expect(gate.message(msg('2'))).toBeNull()
 expect(gate.signal(sub('s','test'))).toBeNull()
 expect(gate.signal(sub('s'))).toBe('subscription')
 now=4000;expect(gate.signal(sub('s'))).toBeNull()
 expect(gate.message(msg('2'))).toBeNull()
 expect(gate.message(msg('3'))).toBe('chat')
})
it('resolves only authored choices, with no fictitious fallback',()=>{
 expect(resolveReaction('subscription',[{id:'m1',name:'Nod'}],[{id:'e1',name:'Smile'}])).toMatchObject({motion:'m1',expression:'e1'})
 expect(resolveReaction('raid',[],[])).toMatchObject({motion:null,expression:null})
})

it('prefers distinct authored social gestures and bounds dwell',()=>{
 const clips=[{id:'nod',name:'Nod',duration:1.58},{id:'wave',name:'Wave',duration:2.6},{id:'dance',name:'Dance',duration:99},{id:'jump',name:'Jump',duration:.2}]
 expect(resolveReaction('chat',clips,[])).toMatchObject({motion:'nod',durationMs:1830})
 expect(resolveReaction('raid',clips,[])).toMatchObject({motion:'wave',durationMs:2850})
 expect(resolveReaction('hype-train',clips,[])).toMatchObject({motion:'dance',durationMs:4000})
 expect(resolveReaction('cheer',clips,[])).toMatchObject({motion:'jump',durationMs:1800})
})

it('does not let ordinary chat interrupt a long celebration',()=>{
 let now=0;const gate=createPortableReactionGate(()=>now)
 expect(gate.signal(sub('s'))).toBe('subscription')
 gate.hold(4000)
 now=3000;expect(gate.message(msg('m'))).toBeNull()
 now=4100;expect(gate.message(msg('m2'))).toBe('chat')
})
