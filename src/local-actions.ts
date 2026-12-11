import {profileKey} from './source-profiles';
import type {OverlayEditorView} from './options';
export type LocalActionName='pause'|'resume'|'skip'|'replay'|'clear'|'mute'|'unmute'|'test-command'|'test-event'|'playalong-reaction';
export type LocalAction={view:OverlayEditorView;target:string;action:LocalActionName;key?:string};
export function normalizeLocalAction(value:unknown):LocalAction|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const p=value as Record<string,unknown>;
 if(Object.keys(p).some(k=>!['view','target','action','key'].includes(k))||!profileKey(p.view,p.target))return null;
 const view=p.view as OverlayEditorView,action=p.action;
 if(typeof action!=='string')return null;
 const events=view==='events',triggers=view==='chat'||view==='wall';
 if(action==='playalong-reaction'){
  if(view!=='wall'||typeof p.key!=='string'||!['heart','spark','bounce'].includes(p.key))return null;
  return {view,target:p.target as string,action,key:p.key};
 }
 if(action==='test-command'||action==='test-event'){
  if(!triggers||typeof p.key!=='string'||!(action==='test-command'?/^![a-z][a-z0-9_-]{0,23}$/:/^(?:[a-z-]{1,32}|reward-redemption:[A-Za-z0-9_-]{1,128}|chorus:(?:[2-9]|1[0-9]|20))$/).test(p.key))return null;
  return {view,target:p.target as string,action,key:p.key};
 }
 if(p.key!==undefined)return null;
 if(action!=='clear'&&!(events&&['pause','resume','skip','replay','mute','unmute'].includes(action))&&!(triggers&&(action==='mute'||action==='unmute')))return null;
 return {view,target:p.target as string,action:action as LocalActionName};
}
/** Separate manual and scene holds; only resume a pause acquired here. */
export function createPlaybackHolds(playback:{pause():boolean;resume():boolean}){
 const holds=new Set<'manual'|'scene'>();let owned=false;
 function reconcile(){if(holds.size){if(!owned)owned=playback.pause();}else if(owned){owned=false;playback.resume();}}
 return {
  set(kind:'manual'|'scene',held:boolean){if(held)holds.add(kind);else holds.delete(kind);reconcile();},
  restore(){owned=false;reconcile();},
  held:()=>holds.size>0,
 };
}
export function subscribeLocalActions(view:OverlayEditorView,target:string,apply:(action:LocalAction)=>void,status:(state:string)=>void){
 const stream=new EventSource('/api/actions/stream?'+new URLSearchParams({view,target}));
 let disposed=false;
 stream.onmessage=e=>{
  if(disposed)return;
  try{
   const p=JSON.parse(e.data);
   if(p?.type==='ready'){status('connected');return;}
   if(!p||!Number.isSafeInteger(p.issuedAt)||Math.abs(Date.now()-p.issuedAt)>2000)return;
   const {issuedAt,...value}=p,action=normalizeLocalAction(value);
   if(action?.view===view&&action.target===target)apply(action);
  }catch{/* ignore invalid frames */}
 };
 stream.onerror=()=>{if(!disposed)status('disconnected');};
 return {dispose(){disposed=true;stream.close();stream.onmessage=null;stream.onerror=null;}};
}
