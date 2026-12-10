import {observeSurfaceVisibility} from './obs-visibility';
import {prefersReducedMotion,subscribeReducedMotion} from './reduced-motion';
let sequence=0;
const NS='http://www.w3.org/2000/svg';
const SEEDS=[17,41,73,109] as const;

/** Four immutable SVG filters per wall; never mutate turbulence seeds.
 * The browser may still repaint; filter reuse is not a raster-cache guarantee. */
export function mountBoilingInk(root:HTMLElement):()=>void{
 const doc=root.ownerDocument,win=doc.defaultView;
 const svg=doc.createElementNS(NS,'svg');
 svg.dataset.wallBoilResource='true';
 svg.setAttribute('width','0');svg.setAttribute('height','0');
 svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
 svg.style.position='absolute';svg.style.pointerEvents='none';
 const defs=doc.createElementNS(NS,'defs');svg.append(defs);
 const base='overlay-boil-'+(++sequence);
 const ids=SEEDS.map((seed,i)=>{
  const filter=doc.createElementNS(NS,'filter');filter.id=base+'-'+i;
  for(const [k,v] of Object.entries({x:'-12%',y:'-12%',width:'124%',height:'124%','color-interpolation-filters':'sRGB'}))filter.setAttribute(k,v);
  const noise=doc.createElementNS(NS,'feTurbulence');
  for(const [k,v] of Object.entries({type:'fractalNoise',baseFrequency:'.065 .065',numOctaves:'2',seed:String(seed),result:'paper-noise'}))noise.setAttribute(k,v);
  const displacement=doc.createElementNS(NS,'feDisplacementMap');
  for(const [k,v] of Object.entries({in:'SourceGraphic',in2:'paper-noise',scale:'3.5',xChannelSelector:'R',yChannelSelector:'G'}))displacement.setAttribute(k,v);
  filter.append(noise,displacement);defs.append(filter);
  return filter.id;
 });
 root.prepend(svg);
 let phase=0,timer:number|undefined,visible=false,disposed=false;
 const paint=(index:number)=>{phase=index;root.style.setProperty('--wall-boil-filter','url("#'+ids[index]+'")');};
 paint(0);
 const stop=()=>{if(timer!==undefined)win?.clearTimeout(timer);timer=undefined;};
 const eligible=()=>!disposed&&visible&&visibility.visible()&&!prefersReducedMotion(win)&&root.isConnected;
 const reconcile=()=>{
  if(!eligible()){stop();if(prefersReducedMotion(win)&&!disposed)paint(0);return;}
  if(timer===undefined)timer=win?.setTimeout(()=>{
   timer=undefined;
   if(eligible())paint((phase+1)%ids.length);
   reconcile();
  },125);
 };
 // Without IntersectionObserver, the static frame remains a safe fallback.
 const observer=typeof win?.IntersectionObserver==='function'?new win.IntersectionObserver(entries=>{
  visible=entries.some(entry=>entry.isIntersecting);reconcile();
 }):undefined;
 const visibility=observeSurfaceVisibility(doc,reconcile);
 observer?.observe(root);
 const stopPreference=subscribeReducedMotion(win,reconcile);
 return ()=>{
  if(disposed)return;
  disposed=true;stop();observer?.disconnect();
  visibility.dispose();
  stopPreference();
  svg.remove();root.style.removeProperty('--wall-boil-filter');
 };
}
