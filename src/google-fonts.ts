/** Google Fonts CSS2 font-loader and catalog helpers. Family names are data,
 * never raw CSS/URLs. Catalog is checked into public/ for offline browsing. */
export const LEGIBILITY_FONT_CHOICES=['Atkinson Hyperlegible','Lexend','IBM Plex Sans'] as const;
export function normalizeFontWeight(value:unknown):number {return typeof value==='number'&&Number.isFinite(value)?Math.min(700,Math.max(400,Math.round(value/100)*100)):400;}
export interface GoogleFontFamily {
  family:string;
  category:string;
  subsets?:readonly string[];
  weights?:readonly number[];
}
const SAFE_FAMILY=/^[A-Za-z0-9][A-Za-z0-9 &'()+.,!_-]{0,99}$/;
export function normalizeGoogleFontFamily(input:unknown):string {
  return typeof input==='string' && SAFE_FAMILY.test(input.trim()) ? input.trim() : '';
}
export function googleFontCssUrl(input:unknown,weight=400):string|null {
  const family=normalizeGoogleFontFamily(input);
  if(!family)return null;
  const w=normalizeFontWeight(weight);
  const params=new URLSearchParams({family:w===400?family:family+':wght@'+w,display:'swap'});
  return 'https://fonts.googleapis.com/css2?'+params.toString();
}
/** Collect unique sorted script/subset names present in a font catalog snapshot. */
export function collectFontSubsets(fonts:readonly GoogleFontFamily[]):string[] {
  const set=new Set<string>();
  for(const item of fonts){
    if(Array.isArray(item.subsets))for(const s of item.subsets)if(typeof s==='string'&&s.trim())set.add(s.trim());
  }
  return [...set].sort((a,b)=>a.localeCompare(b));
}
/** Excludes fonts that don't match the typed name rather than suggesting a
 * vaguely similar-but-different substitute. Original snapshot order is popular-first. */
export function searchGoogleFonts(
  fonts:readonly GoogleFontFamily[],term:string,category?:string,limit=40,subset?:string,
):GoogleFontFamily[] {
  const q=term.trim().toLowerCase();
  const wantedSubset=subset?.trim().toLowerCase()||'';
  const list=fonts.filter(item=>(!category || item.category===category) &&
    (!wantedSubset || (Array.isArray(item.subsets) && item.subsets.some(s=>s.toLowerCase()===wantedSubset))) &&
    item.family.toLowerCase().includes(q));
  if(q)list.sort((a,b)=>{
    const ap=a.family.toLowerCase().startsWith(q) ? 0 : 1;
    const bp=b.family.toLowerCase().startsWith(q) ? 0 : 1;
    return ap-bp;
  });
  return list.slice(0,Math.max(0,Math.min(100,limit)));
}
/** A single stylesheet per source document; swapping choices replaces it. */
export function loadGoogleFont(familyName:string,doc:Document=document,weight=400):boolean {
  const family=normalizeGoogleFontFamily(familyName),w=normalizeFontWeight(weight);
  const url=googleFontCssUrl(family,w);
  const previous=doc.querySelector<HTMLLinkElement>('link[data-google-font-sheet]');
  if(!url) {previous?.remove();return false;}
  const key=family+'|'+w;
  if(previous?.dataset.googleFontRequest===key)return true;
  const localUrl='/api/fonts/css?family='+encodeURIComponent(family)+(w===400?'':'&weight='+w);
  const sheet=doc.createElement('link');
  sheet.rel='stylesheet';
  sheet.dataset.googleFontSheet='true';
  sheet.dataset.googleFontRequest=key;
  // Retain the existing proxy/direct fallback. A family without the
  // requested face can still load its regular face; CSS may synthesize weight.
  const browserOnly=import.meta.env.VITE_OVERLAY_BROWSER_ONLY==='1';
  const candidates=[...(browserOnly?[]:[localUrl]),url,...(w===400?[]:[...(browserOnly?[]:['/api/fonts/css?family='+encodeURIComponent(family)]),googleFontCssUrl(family)!])];
  let index=0;
  sheet.onerror=()=>{if(++index<candidates.length)sheet.href=candidates[index]!;};
  sheet.href=candidates[0]!;
  if(previous)previous.replaceWith(sheet);
  else doc.head.append(sheet);
  return true;
}
