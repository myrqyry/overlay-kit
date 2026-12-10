import type {StageRegion} from './stage-source';
import type {StageFormat} from './stage-layout';
export type SafeMargin=0|5|10;
export interface ReservedRegion{name:string;region:StageRegion}
export interface StageSafeAreas{margin:SafeMargin;regions:ReservedRegion[]}
const record=(raw:unknown):raw is Record<string,unknown>=>!!raw&&typeof raw==='object'&&!Array.isArray(raw);
const nameOf=(raw:unknown)=>typeof raw==='string'&&raw.trim().length>0&&raw.trim().length<=32&&!/[\u0000-\u001f\u007f]/.test(raw)?raw.trim():null;
function validRegion(raw:unknown):StageRegion|null{
 if(!record(raw))return null;
 const {x,y,width,height}=raw;
 if(typeof x!=='number'||typeof y!=='number'||typeof width!=='number'||typeof height!=='number'||![x,y,width,height].every(Number.isFinite)||x<0||y<0||width<1||height<1||x+width>100||y+height>100)return null;
 return {x,y,width,height};
}
function restore(raw:unknown):StageSafeAreas{
 const state:StageSafeAreas={margin:0,regions:[]};
 if(!record(raw))return state;
 if(raw.margin===5||raw.margin===10)state.margin=raw.margin;
 if(Array.isArray(raw.regions))for(const item of raw.regions){
  if(!record(item))continue;
  const name=nameOf(item.name),region=validRegion(item.region);
  if(name&&region&&!state.regions.some(r=>r.name===name))state.regions.push({name,region});
  if(state.regions.length===8)break;
 }
 return state;
}
export function restoreStageSafeAreas(raw:unknown):Record<StageFormat,StageSafeAreas>{
 return {landscape:restore(record(raw)?raw.landscape:null),portrait:restore(record(raw)?raw.portrait:null)};
}
export function saveReservedRegion(state:StageSafeAreas,rawName:string,rawRegion:StageRegion,previous?:string):StageSafeAreas{
 const name=nameOf(rawName),region=validRegion(rawRegion);
 if(!name)throw Error('Enter a region name of 1–32 characters.');
 if(!region)throw Error('Region must fit inside the canvas (minimum 1% size).');
 const index=state.regions.findIndex(r=>r.name===previous);
 if(state.regions.some((r,i)=>r.name===name&&i!==index))throw Error('A region with that name already exists.');
 if(index<0&&state.regions.length>=8)throw Error('Save up to eight regions per format.');
 const regions=state.regions.slice();
 if(index<0)regions.push({name,region});else regions[index]={name,region};
 return {...state,regions};
}
export function removeReservedRegion(state:StageSafeAreas,name:string):StageSafeAreas{return {...state,regions:state.regions.filter(r=>r.name!==name)};}
export function stageAreaWarnings(r:StageRegion,state:StageSafeAreas):string[]{
 const warnings:string[]=[],m=state.margin;
 if(m&&(r.x<m||r.y<m||r.x+r.width>100-m||r.y+r.height>100-m))warnings.push('Outside safe margin');
 for(const {name,region:t} of state.regions)if(Math.min(r.x+r.width,t.x+t.width)>Math.max(r.x,t.x)&&Math.min(r.y+r.height,t.y+t.height)>Math.max(r.y,t.y))warnings.push(name);
 return warnings;
}
