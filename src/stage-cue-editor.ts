import {type OverlayOptions,type OverlayEditorView} from './options';
import {parseTriggerRules,serializeTriggerRules} from './overlay-triggers';
export const CUE_VIEWS=['wall','chat','avatars','events'] as const;
export const CUE_GROUP_KEYS={wall:'wallCueGroup',chat:'chatCueGroup',avatars:'avatarCueGroup',events:'eventCueGroup'} as const;
type Settings=Record<OverlayEditorView,OverlayOptions>;
export interface CueEditorDraft {group:number;participants:Record<OverlayEditorView,boolean>;rules:string;mixed:boolean}
export function readCueEditorDraft(current:Settings):CueEditorDraft{
 const groups=CUE_VIEWS.map(view=>current[view][CUE_GROUP_KEYS[view]]);
 return {group:groups[0]||groups.find(n=>n>0)||1,mixed:new Set(groups.filter(n=>n>0)).size>1,rules:current.wall.wallTriggerRules,
 participants:Object.fromEntries(CUE_VIEWS.map((view,i)=>[view,groups[i]!>0])) as CueEditorDraft['participants']};
}
export function planCueEditorChange(current:Settings,draft:CueEditorDraft){
 const parsed=parseTriggerRules(draft.rules,'wall'),errors=[...parsed.errors];
 if(!Number.isInteger(draft.group)||draft.group<1||draft.group>99)errors.unshift('Group must be an integer from 1 to 99.');
 if(errors.length)return {next:current,errors};
 const next={...current};
 for(const view of CUE_VIEWS){
  const key=CUE_GROUP_KEYS[view],group=draft.participants[view]?draft.group:0;
  if(current[view][key]!==group)next[view]={...current[view],[key]:group};
 }
 const rules=serializeTriggerRules(draft.rules,'wall');
 if(next.wall.wallTriggerRules!==rules)next.wall={...next.wall,wallTriggerRules:rules};
 return {next,errors};
}
