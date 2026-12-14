import type {SocialSignalV1} from '@myrqyry/chatbus';
import {isPhysicalWallField,type WallField} from './wall-force-fields';

export interface WallEnvironment {wallWind:number;wallGravity:number;wallRaidShockwave:boolean;wallShockwaveStrength:number}
export const DEFAULT_WALL_ENVIRONMENT:Readonly<WallEnvironment>=Object.freeze({wallWind:0,wallGravity:0,wallRaidShockwave:false,wallShockwaveStrength:1});
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
const finite=(n:number|undefined,fallback:number,min:number,max:number)=>typeof n==='number'&&Number.isFinite(n)?clamp(n,min,max):fallback;
export function normalizeWallEnvironment(patch:Partial<WallEnvironment>={}):WallEnvironment{
 return {wallWind:finite(patch.wallWind,0,-400,400),wallGravity:finite(patch.wallGravity,0,-600,600),wallRaidShockwave:patch.wallRaidShockwave===true,wallShockwaveStrength:finite(patch.wallShockwaveStrength,1,.25,2)};
}
export function wallEnvironmentApplicable(settings:{motion?:string;wallField?:WallField}):boolean{
 return isPhysicalWallField(settings.wallField)||((settings.wallField===undefined||settings.wallField==='none')&&(settings.motion==='collide'||settings.motion==='gravity'));
}
interface Body {x:number;y:number;vx:number;vy:number;width:number;height:number}
function limit(body:Body,max:number){
 const speed=Math.hypot(body.vx,body.vy);if(speed>max){body.vx*=max/speed;body.vy*=max/speed;}
}
export function applyWallEnvironment(bodies:Body[],dt:number,rate:number,settings:Readonly<WallEnvironment>){
 if(!settings.wallWind&&!settings.wallGravity)return;
 for(const body of bodies){
  body.vx+=settings.wallWind*dt*rate*rate;body.vy+=settings.wallGravity*dt*rate*rate;
  limit(body,400*rate);
 }
}
/** One radial impulse, not an animation or an additional clock. */
export function applyWallShockwave(bodies:Body[],width:number,height:number,strength:number,rate:number){
 const magnitude=180*finite(strength,1,.25,2)*rate;
 for(const body of bodies){
  const dx=body.x+body.width/2-width/2,dy=body.y+body.height/2-height/2,d=Math.hypot(dx,dy);
  if(d<.001)continue;
  body.vx+=magnitude*dx/d;body.vy+=magnitude*dy/d;limit(body,400*rate);
 }
}
/** Shared normalized event evidence only; bounded replay suppression and rate limit. */
export function createRaidShockwaveGate(now:()=>number=Date.now){
 const seen=new Set<string>();let last=-Infinity;
 return {accept(signal:SocialSignalV1,allowTest=false):boolean{
  if(signal?.schemaVersion!==1||signal.producer!=='chatbus'||signal.event?.type!=='raid'||!signal.source||
    (signal.source.origin!=='live'&&!(allowTest&&signal.source.origin==='test'))||!Number.isSafeInteger(signal.event.occurredAtMs))return false;
  const short=(value:unknown)=>typeof value==='string'?value.slice(0,180):'';
  const key=JSON.stringify([short(signal.source.platform),short(signal.source.channelId??signal.source.channelName),signal.source.origin,
   short(signal.event.id)||[signal.event.occurredAtMs,short(signal.actor?.id??signal.actor?.username),short(signal.upstreamBatchId)]]);
  if(seen.has(key))return false;
  seen.add(key);if(seen.size>256)seen.delete(seen.values().next().value!);
  const time=now();if(time-last<2500)return false;
  last=time;return true;
 }};
}
