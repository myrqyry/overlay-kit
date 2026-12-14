/** Local, bounded forces on the existing wall collision bodies. */
export const PHYSICAL_WALL_FIELDS=['magnetic','repel','vortex','cohesion'] as const;
export type PhysicalWallField=typeof PHYSICAL_WALL_FIELDS[number];
export type WallField='none'|'constellation'|'recursion'|PhysicalWallField;
export interface WallForceSettings {wallFieldStrength:number;wallFieldRadius:number}
export const DEFAULT_WALL_FORCE_SETTINGS:Readonly<WallForceSettings>=Object.freeze({wallFieldStrength:1,wallFieldRadius:240});
export const isPhysicalWallField=(value:unknown):value is PhysicalWallField=>PHYSICAL_WALL_FIELDS.some(field=>field===value);
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
export function normalizeWallForceSettings(settings:Partial<WallForceSettings>={}):WallForceSettings{
 const finite=(v:number|undefined,fallback:number,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)?clamp(v,min,max):fallback;
 return {wallFieldStrength:finite(settings.wallFieldStrength,1,.25,3),wallFieldRadius:finite(settings.wallFieldRadius,240,60,600)};
}
interface Body {x:number;y:number;vx:number;vy:number;width:number;height:number}
/** Pair impulses are equal and opposite. Sorted center-X sweep checks at most
 * 48 subsequent candidates per body, even if all emotes spawn in one spot.
 * No persistent pair graph, timers or per-body animation owners. */
export function applyWallForces(bodies:Body[],width:number,height:number,dt:number,rate:number,mode:PhysicalWallField,settings:Readonly<WallForceSettings>):void{
 const {wallFieldStrength:strength,wallFieldRadius:radius}=settings;
 const gain=360*strength*rate*rate*dt;
 const drag=Math.exp(-(mode==='cohesion'?3:mode==='magnetic'?1.6:1.1)*dt*rate);
 const sorted=bodies.map(body=>({body,x:body.x+body.width/2,y:body.y+body.height/2})).sort((a,b)=>a.x-b.x);
 for(const entry of sorted){
  entry.body.vx*=drag;entry.body.vy*=drag;
  if(mode==='vortex'){
   const dx=width/2-entry.x,dy=height/2-entry.y,dist=Math.hypot(dx,dy);
   if(dist>1){
    const pull=clamp((dist-Math.min(width,height)*.22)/Math.max(1,Math.min(width,height)*.4),-.6,1);
    const ux=dx/dist,uy=dy/dist;
    entry.body.vx+=gain*(ux*pull*.65+uy*.85);
    entry.body.vy+=gain*(uy*pull*.65-ux*.85);
   }
  }
 }
 for(let i=0;i<sorted.length;i++){
  const a=sorted[i]!;
  for(let j=i+1;j<Math.min(sorted.length,i+49);j++){
   const b=sorted[j]!,dx=b.x-a.x;
   if(dx>=radius)break;
   const dy=b.y-a.y,dist=Math.hypot(dx,dy);
   if(dist>=radius||dist<.001)continue;
   const ux=dx/dist,uy=dy/dist,falloff=1-dist/radius;
   const desired=(Math.hypot(a.body.width*ux,a.body.height*uy)+Math.hypot(b.body.width*ux,b.body.height*uy))/2+8;
   const radial=mode==='repel'?-1:mode==='cohesion'?clamp((dist-desired)/Math.max(1,radius*.25),-1,1):mode==='vortex'?.18:1;
   const tangent=mode==='vortex'?-.35:0;
   const impulse=gain*falloff;
   const fx=impulse*(radial*ux-tangent*uy),fy=impulse*(radial*uy+tangent*ux);
   a.body.vx+=fx;a.body.vy+=fy;b.body.vx-=fx;b.body.vy-=fy;
  }
 }
 for(const {body} of sorted){
  const speed=Math.hypot(body.vx,body.vy),limit=240*rate;
  if(speed>limit){body.vx*=limit/speed;body.vy*=limit/speed;}
 }
}
