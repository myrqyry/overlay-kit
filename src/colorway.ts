import snapshot from './colorway-palettes.json';
export const COLORWAY_THEMES=snapshot.themes;
export const COLORWAY_SOURCE={url:snapshot.source,commit:snapshot.commit};
const byId=new Map(COLORWAY_THEMES.map(t=>[t.id,t]));
export const findColorway=(id:unknown)=>typeof id==='string'?byId.get(id):undefined;
const rgb=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
function composite(color:string,base:string){
 const a=color.length===9?parseInt(color.slice(7),16)/255:1;
 return rgb(color).map((n,i)=>Math.round(n*a+rgb(base)[i]!*(1-a)));
}
const hex=(channels:number[])=>'#'+channels.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('');
const luminance=(channels:number[])=>channels.map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i]!,0);
export function themeContrast(fg:string,bg:string){
 const b=luminance(rgb(bg)),f=luminance(composite(fg,bg));
 return (Math.max(b,f)+.05)/(Math.min(b,f)+.05);
}
/** Luminance-only screening of raw status roles on the opaque dock surface.
 * The pair threshold is a UI heuristic, not a CVD simulation or WCAG rating. */
export function statusToneHint(palette:{window:string;dock:string;success:string;warning:string;danger:string},dark:boolean){
 const windowBg=hex(composite(palette.window,dark?'#000000':'#ffffff'));
 const bg=hex(composite(palette.dock,windowBg));
 const tones=[palette.success,palette.warning,palette.danger].map(c=>hex(composite(c,bg)));
 const minPairContrast=Math.min(themeContrast(tones[0]!,tones[1]!),themeContrast(tones[0]!,tones[2]!),themeContrast(tones[1]!,tones[2]!));
 const minBackgroundContrast=Math.min(...tones.map(c=>themeContrast(c,bg)));
 return {minPairContrast,minBackgroundContrast,separated:minPairContrast>=1.5&&minBackgroundContrast>=3};
}
export const COLORWAY_CHOICES=[{value:'original',label:'Overlay Kit original'},...COLORWAY_THEMES.map(t=>({value:t.id,label:t.name+' · '+(statusToneHint(t.palette,t.dark).separated?'distinct status tones':'similar status tones')}))];
/** Preserve raw upstream roles. Derive readable web foregrounds separately. */
export function readableColor(fg:string,bg:string,target=4.5){
 const solid=hex(composite(fg,bg));if(themeContrast(solid,bg)>=target)return solid;
 const endpoint=themeContrast('#ffffff',bg)>themeContrast('#000000',bg)?255:0;
 const c=rgb(solid);
 for(let step=1;step<=100;step++){
  const candidate=hex(c.map(n=>n+(endpoint-n)*step/100));
  if(themeContrast(candidate,bg)>=target)return candidate;
 }
 return endpoint===255?'#ffffff':'#000000';
}
const variable=(name:string)=>'--cw-'+name.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
export function applyColorway(root:HTMLElement,id:string){
 const theme=findColorway(id);
 if(!theme)return {dispose(){}};
 const p=theme.palette,vars:Record<string,string>={};
 for(const [key,value] of Object.entries(p))vars[variable(key)]=value;
 const bg=hex(composite(p.window,theme.dark?'#000000':'#ffffff'));
 vars['--cw-readable-text']=readableColor(p.text,bg);
 vars['--cw-readable-muted']=readableColor(p.muted,bg);
 vars['--cw-readable-accent']=readableColor(p.primary,bg);
 vars['--cw-on-accent']=readableColor(p.inverse,hex(composite(p.primary,bg)));
 vars['--cw-on-selected']=readableColor(p.text,hex(composite(p.selected,bg)));
 vars['--cw-surface-text']=readableColor(p.text,hex(composite(p.dock,bg)));
 vars['--cw-surface-muted']=readableColor(p.muted,hex(composite(p.dock,bg)));
 vars['--cw-surface-accent']=readableColor(p.primary,hex(composite(p.dock,bg)));
 vars['--cw-button-text']=readableColor(p.text,hex(composite(p.button,bg)));
 vars['--cw-button-hover-text']=readableColor(p.text,hex(composite(p.buttonHover,bg)));
 vars['--cw-base-text']=readableColor(p.text,hex(composite(p.base,bg)));
 vars['--cw-input-muted']=readableColor(p.muted,hex(composite(p.input,bg)));
 vars['--cw-input-text']=readableColor(p.text,hex(composite(p.input,bg)));
 vars['--cw-success-text']=readableColor(p.success,bg);
 vars['--cw-warning-text']=readableColor(p.warning,bg);
 vars['--cw-danger-text']=readableColor(p.danger,bg);
 for(const [key,value] of Object.entries(vars))root.style.setProperty(key,value);
 root.dataset.colorway=theme.id;root.dataset.colorwayScheme=theme.dark?'dark':'light';
 return {dispose(){
  if(root.dataset.colorway!==theme.id)return;
  for(const key of Object.keys(vars))root.style.removeProperty(key);
  delete root.dataset.colorway;delete root.dataset.colorwayScheme;
 }};
}
