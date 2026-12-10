import {writeOptions,type OverlayOptions,type OverlayEditorView} from './options';
import {createStageSnapshot,stageSnapshotURL} from './stage-source';
import type {StageLayout} from './stage-layout';
import {VISUAL_EVENTS} from './visual-trigger-editor';
export const REHEARSAL_ROLES=['viewer','subs','vip','mods','broadcaster'] as const;
export type RehearsalRole=typeof REHEARSAL_ROLES[number];
export type RehearsalAction={kind:'command';key:string;role:RehearsalRole}|{kind:'event';key:string;count:number}|{kind:'chorus';count:number}|{kind:'sample'};
export function normalizeRehearsalAction(raw:unknown):RehearsalAction|null{
 if(!raw||typeof raw!=='object')return null;
 const r=raw as Record<string,unknown>;
 if(r.kind==='sample')return {kind:'sample'};
 if(r.kind==='command'&&typeof r.key==='string'&&/^![a-z][a-z0-9_-]{0,23}$/i.test(r.key)&&REHEARSAL_ROLES.includes(r.role as RehearsalRole))return {kind:'command',key:r.key.toLowerCase(),role:r.role as RehearsalRole};
 const count=r.count;
 if(typeof count!=='number'||!Number.isSafeInteger(count)||count<1||count>999999999)return null;
 if(r.kind==='chorus'&&count>=2&&count<=20)return {kind:'chorus',count};
 if(r.kind==='event'&&typeof r.key==='string'&&(VISUAL_EVENTS.some(k=>k!=='command'&&k!=='chorus'&&k===r.key)||/^reward-redemption:[A-Za-z0-9_-]{1,128}$/.test(r.key)))return {kind:'event',key:r.key,count};
 return null;
}
export function rehearsalStageURL(base:string,settings:Record<OverlayEditorView,OverlayOptions>,layout:StageLayout,enabled:readonly OverlayEditorView[]){
 const snapshot=createStageSnapshot(base,layout.order.filter(v=>enabled.includes(v)).map(view=>({view,url:view+'.html?'+writeOptions(settings[view],view)+'&live=0',region:layout.regions[view]})));
 const url=new URL(stageSnapshotURL(base,snapshot));url.searchParams.set('rehearsal','1');return url.href;
}
