/** Optical styling from the existing projected depth and screen velocity.
 * No clock, image copies, or per-emote resources beyond CSS properties. */
export interface WallDepthOptics {
 wallDepthBlur:number;
 wallFocusPlane:number;
 wallDepthLight:number;
 wallMotionBlur:number;
}
export const DEFAULT_DEPTH_OPTICS:Readonly<WallDepthOptics>=Object.freeze({wallDepthBlur:0,wallFocusPlane:100,wallDepthLight:0,wallMotionBlur:0});
export const MAX_OPTICAL_EMOTES=24;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const percent=(n:number|undefined,fallback=0)=>typeof n==='number'&&Number.isFinite(n)?clamp(n,0,100):fallback;
export function normalizeDepthOptics(settings:Partial<WallDepthOptics>={}):WallDepthOptics{
 return {wallDepthBlur:percent(settings.wallDepthBlur),wallFocusPlane:percent(settings.wallFocusPlane,100),wallDepthLight:percent(settings.wallDepthLight),wallMotionBlur:percent(settings.wallMotionBlur)};
}
export function depthOptics(z:number,screenSpeed:number,scale:number,settings:Partial<WallDepthOptics>){
 const s=normalizeDepthOptics(settings);
 const depth=clamp(Number.isFinite(z)?1+z:0,0,1);
 const focus=Math.abs(depth-s.wallFocusPlane/100);
 const speed=clamp(Number.isFinite(screenSpeed)?screenSpeed:0,0,1000);
 const light=s.wallDepthLight/100;
 const blurScreen=Math.min(10,7*focus*focus*s.wallDepthBlur/100+5*speed/1000*s.wallMotionBlur/100);
 const localScale=clamp(Number.isFinite(scale)?scale:1,.25,3);
 return {blur:Math.round(blurScreen/localScale*10)/10,brightness:Math.round((1+light*(.14-.49*(1-depth)))*100)/100,saturation:Math.round((1-light*.42*(1-depth))*100)/100};
}
export function createDepthOptics(){
 const active=new Map<HTMLElement,string>();
 const clear=(element:HTMLElement)=>{
  if(!active.delete(element))return;
  element.style.removeProperty('--wall-depth-filter');delete element.dataset.wallDepthOptics;
 };
 return {apply(element:HTMLElement,z:number,screenSpeed:number,scale:number,settings:Partial<WallDepthOptics>){
  const {blur,brightness,saturation}=depthOptics(z,screenSpeed,scale,settings);
  if(blur===0&&brightness===1&&saturation===1){clear(element);return;}
  if(!active.has(element)&&active.size>=MAX_OPTICAL_EMOTES)return;
  const filter='blur('+blur+'px) brightness('+brightness+') saturate('+saturation+')';
  if(active.get(element)===filter)return;
  active.set(element,filter);element.style.setProperty('--wall-depth-filter',filter);element.dataset.wallDepthOptics='true';
 },clear,dispose(){for(const element of active.keys())clear(element);}};
}
