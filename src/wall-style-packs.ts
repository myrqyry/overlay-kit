import {mountBoilingInk} from './wall-boiling-ink';
import {createLocalStyleRegistry,type LocalStylePack} from './style-pack-registry';

/** Emote-wall material treatments, separate from motion/placement/lifetime. */
export type WallStylePack=LocalStylePack;
export type BuiltinWallStyle='original'|'cut-paper'|'ink-wash'|'holo-foil'|'boiling-ink';

const SVG_NS='http://www.w3.org/2000/svg';
type FilterAttrs=Record<string,string>;
type MaterialKind='paper'|'ink'|'foil';
let nextMaterialFilter=0;

/** All material passes operate on the composed alpha artwork. Each wall or
 * event material host owns one immutable resource, not one filter per emote. */
function mountMaterial(root:HTMLElement,kind:MaterialKind,build:(filter:SVGFilterElement)=>void):()=>void {
  const doc=root.ownerDocument,svg=doc.createElementNS(SVG_NS,'svg');
  svg.setAttribute('data-wall-'+kind+'-resource','true');
  svg.setAttribute('width','0');svg.setAttribute('height','0');
  svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  svg.style.position='absolute';svg.style.pointerEvents='none';
  const filter=doc.createElementNS(SVG_NS,'filter');
  filter.id='overlay-wall-'+kind+'-'+(++nextMaterialFilter);
  for(const [k,v] of Object.entries({x:'-30%',y:'-30%',width:'160%',height:'160%','color-interpolation-filters':'sRGB'}))filter.setAttribute(k,v);
  build(filter);
  const defs=doc.createElementNS(SVG_NS,'defs');defs.append(filter);svg.append(defs);
  root.prepend(svg);
  const property=kind==='foil'?'--wall-holo-filter':'--wall-'+kind+'-filter';
  root.style.setProperty(property,'url("#'+filter.id+'")');
  return ()=>{svg.remove();root.style.removeProperty(property);};
}
function primitive<K extends keyof SVGElementTagNameMap>(parent:SVGElement,tag:K,attrs:FilterAttrs={}):SVGElementTagNameMap[K]{
  const e=parent.ownerDocument.createElementNS(SVG_NS,tag);
  for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
  parent.append(e);return e;
}
function merge(filter:SVGFilterElement,...layers:string[]){
  const node=primitive(filter,'feMerge');
  for(const input of layers)primitive(node,'feMergeNode',{in:input});
}
function noise(filter:SVGFilterElement,frequency:string,octaves:string,seed:string,result:string){
  primitive(filter,'feTurbulence',{type:'fractalNoise',baseFrequency:frequency,numOctaves:octaves,seed,result});
}
/** Warm cardstock backing, irregular paper fibers, and a directional cut edge.
 * The original silhouette, dark linework, and layered accessories stay intact. */
function mountCutPaper(root:HTMLElement):()=>void {
  return mountMaterial(root,'paper',filter=>{
    primitive(filter,'feMorphology',{in:'SourceAlpha',operator:'dilate',radius:'1.8',result:'paper-outline'});
    primitive(filter,'feFlood',{'flood-color':'#f8e7c8',result:'cardstock'});
    primitive(filter,'feComposite',{in:'cardstock',in2:'paper-outline',operator:'in',result:'paper-cut'});
    noise(filter,'.43 .27','2','23','paper-fiber');
    // Restrained warm fibers, a little larger than single-pixel noise.
    primitive(filter,'feColorMatrix',{in:'paper-fiber',type:'matrix',values:' .19 .13 .07 0 .76  .18 .13 .07 0 .73  .17 .12 .06 0 .67  0 0 0 0 1',result:'fiber-tone'});
    primitive(filter,'feBlend',{in:'SourceGraphic',in2:'fiber-tone',mode:'multiply',result:'paper-print'});
    primitive(filter,'feComposite',{in:'paper-print',in2:'SourceAlpha',operator:'in',result:'printed-art'});
    merge(filter,'paper-cut','printed-art');
  });
}
/** Watercolor pigment, granulation, feathered alpha and irregular bleed.
 * Preserve the actual drawing rather than merely tinting or blurring it. */
function mountInkWash(root:HTMLElement):()=>void {
  return mountMaterial(root,'ink',filter=>{
    noise(filter,'.018 .031','2','41','pigment-cloud');
    primitive(filter,'feDisplacementMap',{in:'SourceGraphic',in2:'pigment-cloud',scale:'3.2',xChannelSelector:'R',yChannelSelector:'G',result:'wet-art'});
    primitive(filter,'feGaussianBlur',{in:'SourceAlpha',stdDeviation:'1.5',result:'soft-edge'});
    primitive(filter,'feColorMatrix',{in:'soft-edge',type:'matrix',values:'0 0 0 0 .24  0 0 0 0 .18  0 0 0 0 .16  0 0 0 .36 0',result:'ink-bleed'});
    primitive(filter,'feColorMatrix',{in:'wet-art',type:'saturate',values:'.90',result:'pigment'});
    // Larger irregular pigment pools modulate density, while fine grain
    // suggests watercolor paper rather than an opaque texture rectangle.
    primitive(filter,'feColorMatrix',{in:'pigment-cloud',type:'matrix',values:'.44 .25 .12 0 .52  .43 .24 .12 0 .52  .42 .24 .11 0 .49  0 0 0 0 1',result:'wash-density'});
    primitive(filter,'feBlend',{in:'pigment',in2:'wash-density',mode:'multiply',result:'pooled'});
    primitive(filter,'feComposite',{in:'pooled',in2:'wet-art',operator:'in',result:'wet-print'});
    noise(filter,'.45 .52','1','17','paper-grain');
    primitive(filter,'feColorMatrix',{in:'paper-grain',type:'matrix',values:'.22 .15 .08 0 .78  .22 .15 .08 0 .77  .22 .15 .08 0 .75  0 0 0 0 1',result:'granulation'});
    primitive(filter,'feBlend',{in:'wet-print',in2:'granulation',mode:'multiply',result:'granular'});
    primitive(filter,'feComposite',{in:'granular',in2:'wet-art',operator:'in',result:'ink-on-paper'});
    merge(filter,'ink-bleed','ink-on-paper');
  });
}
/** Iridescent diffraction bands, metallic tonal contrast and fine etched
 * grain. All reflections remain inside the actual combined source alpha. */
function mountHoloFoil(root:HTMLElement):()=>void {
  return mountMaterial(root,'foil',filter=>{
    noise(filter,'.012 .065','1','17','diffraction');
    primitive(filter,'feColorMatrix',{in:'diffraction',type:'matrix',values:'1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 0 1',result:'band-coordinate'});
    const spectrum=primitive(filter,'feComponentTransfer',{in:'band-coordinate',result:'spectral-bands'});
    primitive(spectrum,'feFuncR',{type:'table',tableValues:'.10 .24 .92 .98 .32 .18 .75 .97 .45'});
    primitive(spectrum,'feFuncG',{type:'table',tableValues:'.42 .86 .92 .42 .32 .87 .97 .58 .42'});
    primitive(spectrum,'feFuncB',{type:'table',tableValues:'.92 .91 .38 .58 .98 .98 .60 .84 .98'});
    primitive(spectrum,'feFuncA',{type:'linear',slope:'.60'});
    primitive(filter,'feComposite',{in:'spectral-bands',in2:'SourceAlpha',operator:'in',result:'foil-on-art'});
    primitive(filter,'feBlend',{in:'SourceGraphic',in2:'foil-on-art',mode:'soft-light',result:'metallic-art'});
    // Diagonal reflective sheen; an authored local SVG gradient gives clear,
    // continuous specular bands instead of relying on noise alone.
    const sheen='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6acbff" stop-opacity=".12"/><stop offset=".19" stop-color="#8fcfff" stop-opacity=".12"/><stop offset=".28" stop-color="#c7edff" stop-opacity=".65"/><stop offset=".35" stop-color="#fff" stop-opacity=".80"/><stop offset=".40" stop-color="#a5f5dd" stop-opacity=".40"/><stop offset=".50" stop-color="#f4b8ff" stop-opacity=".04"/><stop offset=".66" stop-color="#ffc6e9" stop-opacity=".35"/><stop offset=".74" stop-color="#fff4bc" stop-opacity=".63"/><stop offset=".80" stop-color="#c3f7ff" stop-opacity=".12"/><stop offset="1" stop-color="#a6b6ff" stop-opacity=".06"/></linearGradient></defs><rect width="100" height="100" fill="url(#s)"/></svg>';
    primitive(filter,'feImage',{href:'data:image/svg+xml,'+encodeURIComponent(sheen),preserveAspectRatio:'none',result:'sheen'});
    // Let highlights track the luminance of the underlying artwork, so
    // dark eyes and lettering stay dark rather than becoming white glare.
    primitive(filter,'feColorMatrix',{in:'SourceGraphic',type:'matrix',values:'0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  .30 .58 .12 .08 0',result:'reflectance'});
    primitive(filter,'feComposite',{in:'reflectance',in2:'SourceAlpha',operator:'in',result:'reflectance-mask'});
    primitive(filter,'feComposite',{in:'sheen',in2:'reflectance-mask',operator:'in',result:'sheen-on-art'});
    primitive(filter,'feBlend',{in:'metallic-art',in2:'sheen-on-art',mode:'screen',result:'reflection'});
    primitive(filter,'feComposite',{in:'reflection',in2:'SourceAlpha',operator:'in'});
  });
}

const builtin:readonly WallStylePack[]=Object.freeze([
  Object.freeze({id:'original',name:'Original',description:'Raw emote artwork with no added material effects.'}),
  Object.freeze({id:'cut-paper',name:'Cut Paper',description:'Textured die-cut cardstock with a warm cut edge and layered shadow.',mount:mountCutPaper}),
  Object.freeze({id:'ink-wash',name:'Ink Wash',description:'Watercolor-like pigment pools, fine paper grain and feathered ink bleed.',mount:mountInkWash}),
  Object.freeze({id:'boiling-ink',name:'Boiling Ink',description:'Hand-drawn four-pose ink wobble with visibility-aware motion.',mount:mountBoilingInk}),
  Object.freeze({id:'holo-foil',name:'Holo Foil',description:'Iridescent diffraction bands and diagonal reflective highlights clipped to the original silhouette.',mount:mountHoloFoil}),
]);
const registry=createLocalStyleRegistry('wallStyle',builtin);
export const listWallStylePacks=registry.list;
export const getWallStylePack=registry.get;
export const registerWallStylePack=registry.register;
export const applyWallStylePack=registry.apply;
