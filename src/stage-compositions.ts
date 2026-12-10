import {restoreStageLayout,type StageLayout} from './stage-layout';
export interface StageComposition {name:string;layout:StageLayout}
export interface StageWorkspace {layout:StageLayout;compositions:StageComposition[]}
const LIMIT=32;
const record=(raw:unknown):raw is Record<string,unknown>=>!!raw&&typeof raw==='object'&&!Array.isArray(raw);
const validLayout=(raw:unknown)=>record(raw)&&raw.version===1;
function normalizeName(raw:unknown){
 if(typeof raw!=='string')return null;
 const name=raw.trim();return name&&name.length<=40&&!/[\u0000-\u001f\u007f]/.test(name)?name:null;
}
export function restoreStageCompositions(raw:unknown):StageComposition[]{
 if(!Array.isArray(raw))return [];
 const result:StageComposition[]=[],seen=new Set<string>();
 for(const item of raw){
  if(!record(item)||!validLayout(item.layout))continue;
  const name=normalizeName(item.name);if(!name||seen.has(name))continue;
  seen.add(name);result.push({name,layout:restoreStageLayout(item.layout)});
  if(result.length===LIMIT)break;
 }
 return result;
}
export function saveStageComposition(items:readonly StageComposition[],rawName:string,layout:StageLayout):StageComposition[]{
 const name=normalizeName(rawName);
 if(!name)throw Error('Enter a composition name up to 40 characters.');
 if(items.some(item=>item.name===name))throw Error('A composition with that name already exists.');
 if(items.length>=LIMIT)throw Error('Save up to 32 compositions; remove one first.');
 return [...items,{name,layout:restoreStageLayout(layout)}];
}
export function removeStageComposition(items:readonly StageComposition[],name:string):StageComposition[]{
 return items.filter(item=>item.name!==name);
}
export function parseStageWorkspace(raw:unknown):StageWorkspace{
 if(!record(raw)||!validLayout(raw.layout)||!Array.isArray(raw.compositions))throw Error('Invalid stage settings in backup.');
 return {layout:restoreStageLayout(raw.layout),compositions:restoreStageCompositions(raw.compositions)};
}
