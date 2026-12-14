import type {WallMotionMaterial} from './wall-motion-modifiers';
import {isDeformableMaterial} from './wall-physical-materials';

const NS='http://www.w3.org/2000/svg';
let nextBank=0;
export const MAX_WARPED_EMOTES=24;
const clamp=(n:number,min:number,max:number)=>Number.isFinite(n)?Math.max(min,Math.min(max,n)):min;

/** Quantize the physical envelope so resting artwork doesn't cause filter churn. */
export function surfaceDeformationLevel(material:WallMotionMaterial|undefined,strength:number,approaching:boolean,progress:number,contactAge:number):number{
 if(!isDeformableMaterial(material)||strength<=0)return 0;
 const p=clamp(progress,0,1),t=clamp(contactAge,0,8);
 const envelope=approaching
  ?Math.sin(Math.PI*p)*(material==='paper'?.75+.25*Math.abs(Math.sin(p*Math.PI*5)):.55)
  :material==='gelatin'?Math.exp(-2.2*t)*(.6+.4*Math.abs(Math.cos(4*Math.PI*t)))
  :material==='clay'?.55+.45*Math.exp(-4*t)
  :.7+.3*Math.exp(-5*t);
 return clamp(Math.round(envelope*clamp(strength,0,100)*.04),0,4);
}

/** One static, uniquely scoped four-level SVG bank per active wall. No timer,
 * per-emote filter definitions, image duplication or image decoding. */
export function createWallSurfaceDeformation(root:HTMLElement){
 let resource:SVGSVGElement|null=null,ids:string[]=[],material:WallMotionMaterial|undefined,strength=0;
 const active=new Map<HTMLElement,number>();
 const clear=(element:HTMLElement)=>{
  if(!active.delete(element))return;
  element.style.removeProperty('--wall-surface-warp');delete element.dataset.wallSurfaceLevel;
 };
 const dispose=()=>{
  for(const element of active.keys())clear(element);
  resource?.remove();resource=null;ids=[];
 };
 const configure=(next:WallMotionMaterial|undefined,amount:number)=>{
  const normalized=clamp(amount,0,100);
  if(material===next&&Boolean(strength)===Boolean(normalized)){strength=normalized;return;}
  material=next;strength=normalized;dispose();
  if(!isDeformableMaterial(next)||!normalized)return;
  const doc=root.ownerDocument,svg=doc.createElementNS(NS,'svg'),defs=doc.createElementNS(NS,'defs');
  const prefix='overlay-wall-surface-'+(++nextBank);
  svg.dataset.wallSurfaceResource='true';
  svg.setAttribute('width','0');svg.setAttribute('height','0');svg.setAttribute('aria-hidden','true');
  svg.style.position='absolute';svg.style.pointerEvents='none';
  const profile=next==='gelatin'?{frequency:'.035 .045',octaves:'1',seed:'7',scale:10}
   :next==='clay'?{frequency:'.055 .032',octaves:'2',seed:'13',scale:8}
   :{frequency:'.15 .075',octaves:'2',seed:'23',scale:12};
  for(let level=1;level<=4;level++){
   const f=doc.createElementNS(NS,'filter');f.id=prefix+'-'+level;ids.push(f.id);
   f.setAttribute('x','-30%');f.setAttribute('y','-30%');f.setAttribute('width','160%');f.setAttribute('height','160%');
   f.setAttribute('color-interpolation-filters','sRGB');
   const noise=doc.createElementNS(NS,'feTurbulence');
   noise.setAttribute('type','fractalNoise');noise.setAttribute('baseFrequency',profile.frequency);
   noise.setAttribute('numOctaves',profile.octaves);noise.setAttribute('seed',profile.seed);noise.setAttribute('result','warp');
   const displacement=doc.createElementNS(NS,'feDisplacementMap');
   displacement.setAttribute('in','SourceGraphic');displacement.setAttribute('in2','warp');
   displacement.setAttribute('scale',String(profile.scale*level/4));
   displacement.setAttribute('xChannelSelector','R');displacement.setAttribute('yChannelSelector','G');
   f.append(noise,displacement);defs.append(f);
  }
  svg.append(defs);root.prepend(svg);resource=svg;
 };
 return {configure,apply(element:HTMLElement,level:number){
  const id=ids[level-1];
  if(!id){clear(element);return;}
  if(active.get(element)===level)return;
  if(!active.has(element)&&active.size>=MAX_WARPED_EMOTES)return;
  active.set(element,level);element.style.setProperty('--wall-surface-warp','url("#'+id+'")');element.dataset.wallSurfaceLevel=String(level);
 },clear,dispose(){dispose();material=undefined;strength=0;}};
}
