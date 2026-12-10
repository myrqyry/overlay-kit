import {supportsTriggerArtwork} from './wall-spectacles';
import {TIKTOK_AUDIENCE_TRIGGERS,parseTriggerRules,serializeTriggerRules,rewardTriggerEffects,type TriggerRule,type TriggerView} from './overlay-triggers';
import {EVENT_SOUNDS} from './event-chimes';
export const VISUAL_EVENTS=['command','follow','raid','subscription','gift-subscription','cheer','donation','reward-redemption','chorus','shoutout','ad-break','stream-online','stream-offline',...TIKTOK_AUDIENCE_TRIGGERS] as const;
export const visualEffects=(view:TriggerView)=>[...rewardTriggerEffects(view),'palette',...(view==='chat'?['style:plain','style:paper','style:phosphor']:[])];
export const VISUAL_EFFECTS=visualEffects('wall');
export const VISUAL_SOUNDS=['',...EVENT_SOUNDS.filter(v=>v!=='auto')];
export const hasThreshold=(event:string)=>['raid','gift-subscription','cheer','donation','chorus','tiktok-like'].includes(event);
export interface VisualRuleDraft {event:string;identifier:string;effect:string;palette:string;access:string;duration:string;threshold:string;cooldown:string;sound:string;art:boolean}
export const newVisualRule=():VisualRuleDraft=>({event:'raid',identifier:'',effect:'spotlight',palette:'original',access:'mods',duration:'6',threshold:'',cooldown:'',sound:'',art:false});
export function draftFromRule(rule:TriggerRule):VisualRuleDraft{
 return {event:rule.kind==='command'?'command':rule.key.startsWith('reward-redemption:')?'reward-redemption':rule.key,
 identifier:rule.kind==='command'?rule.key.slice(1):rule.key.startsWith('reward-redemption:')?rule.key.slice('reward-redemption:'.length):'',
 effect:rule.chatStyle?'style:'+rule.chatStyle:rule.palette?'palette':rule.effect,palette:rule.palette??'original',access:rule.access,duration:String(rule.durationMs/1000),
 threshold:rule.minCount===undefined?'':String(rule.minCount),cooldown:rule.cooldownMs===undefined?'':String(rule.cooldownMs/1000),sound:rule.sound??'',art:!!rule.emoteParticles};
}
export function visualRuleLine(d:VisualRuleDraft,view:TriggerView='wall'):{line?:string;errors:string[]}{
 if(!VISUAL_EVENTS.includes(d.event as typeof VISUAL_EVENTS[number])||!visualEffects(view).includes(d.effect))return {errors:['Select a supported event and effect.']};
 const key=d.event==='command'?'!'+d.identifier.trim().replace(/^!/,''):d.event==='reward-redemption'&&d.identifier.trim()?'reward-redemption:'+d.identifier.trim():d.event==='chorus'?'chorus:'+d.threshold:d.event;
 const raw=key+(d.event!=='chorus'&&hasThreshold(d.event)&&d.threshold?' >= '+d.threshold:'')+' -> '+(d.effect==='palette'?'palette:'+d.palette:d.effect)
 +(d.event==='command'?' @'+d.access:'')+(d.cooldown?' cd:'+d.cooldown+'s':'')+(d.sound?' sound:'+d.sound:'')+(d.art&&supportsTriggerArtwork(d.effect)?' art:emotes':'')+' '+d.duration+'s';
 const parsed=parseTriggerRules(raw,view);
 if(parsed.errors.length||parsed.rules.length!==1||/[\r\n]/.test(raw))return {errors:parsed.errors.length?parsed.errors:['Invalid rule.']};
 return {line:serializeTriggerRules(raw,view),errors:[]};
}
export function readVisualRules(text:string,view:TriggerView='wall'):{index:number;rule:TriggerRule}[]{
 if(parseTriggerRules(text,view).errors.length)return [];
 return text.split(/\r?\n/).flatMap((line,index)=>{const rule=parseTriggerRules(line,view).rules[0];return rule?[{index,rule}]:[];});
}
export function changeVisualRules(text:string,index:number|null,draft:VisualRuleDraft|null,view:TriggerView='wall'):{text?:string;errors:string[]}{
 const original=parseTriggerRules(text,view);
 if(original.errors.length)return {errors:original.errors};
 const lines=text.split(/\r?\n/);
 if(index!==null&&!readVisualRules(text,view).some(r=>r.index===index))return {errors:['Rule no longer exists.']};
 if(draft){
  const result=visualRuleLine(draft,view);if(result.line===undefined)return {errors:result.errors};
  if(index===null){if(!text.trim())lines.length=0;lines.push(result.line);}else lines[index]=result.line;
 }else if(index!==null)lines.splice(index,1);
 const next=lines.join('\n'),parsed=parseTriggerRules(next,view);
 return parsed.errors.length?{errors:parsed.errors}:{text:next,errors:[]};
}
