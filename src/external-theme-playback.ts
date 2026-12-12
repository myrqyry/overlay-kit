import {applyBroadcastFrame,externalThemeProvider,type ExternalThemeId} from './broadcast-frames';
const MAX_BYTES=64*1024;
const CACHE_PREFIX='overlay-kit-css-provider-v1:';
type Tokens=Record<string,string>;

/** Read declarations only from a detached, never-adopted stylesheet. */
export function extractThemeTokens(id:ExternalThemeId,css:string):Tokens{
 const sheet=new CSSStyleSheet();
 sheet.replaceSync(css);
 const rules=Array.from(sheet.cssRules).filter((r):r is CSSStyleRule=>r.type===CSSRule.STYLE_RULE);
 const declaration=(selector:string,property:string)=>{
  let value='';
  for(const rule of rules)if(rule.selectorText===selector){
   const next=rule.style.getPropertyValue(property).trim();if(next)value=next;
  }
  if(!value)throw Error('Missing reviewed declaration: '+selector+' '+property);
  return value;
 };
 const resolved=(value:string,depth=0):string=>{
  if(depth>6)throw Error('Theme variable depth exceeded');
  return value.replace(/var\((--[a-z-]+)\)/g,(_,key:string)=>resolved(declaration(':root',key),depth+1));
 };
 // Only CSS primitives and reviewed gradient/shadow syntax, never resource URLs,
 // arbitrary selectors, font-face declarations or variable references.
 const primitive=(value:string,property:string)=>{
  if(!value||value.length>512||! /^[#a-zA-Z0-9(),.%\s+-]+$/.test(value)||
   /(?:url|var|attr|image-set|expression|paint|element)\s*\(/i.test(value)||!CSS.supports(property,value))throw Error('Unsupported theme declaration');
  return value;
 };
 const color=(value:string)=>primitive(resolved(value),'color');
 const out:Tokens={};
 const set=(key:string,value:string)=>{out['--bf-'+key]=value;};
 if(id==='psone-css'){
  const image=primitive(declaration('.container','background-image'),'background-image');
  const stops=/^linear-gradient\(\s*(#[a-f0-9]{6}|rgb\([^)]*\))\s*,\s*(#[a-f0-9]{6}|rgb\([^)]*\))\s*\)$/i.exec(image);
  if(!stops)throw Error('Unexpected panel gradient');
  set('top',color(stops[1]!));set('bottom',color(stops[2]!));set('angle','180deg');
  set('panel-background',image);
  const border=primitive(declaration('.container','border'),'border');
  set('border',border);set('rim',color(declaration('.container','border-color')));
  set('radius',primitive(declaration('.container','border-radius'),'border-radius'));
  set('shadow',primitive(declaration('.container','box-shadow'),'box-shadow'));
  set('text',color(declaration('body','color')));
  set('accent',color(declaration('.title','color')));
  set('inner-rim',color(declaration('.container::before','border-color')));
  set('track',color(declaration('.progress','background-color')));
  set('progress-fill',primitive(declaration('.progress > .bar','background-image'),'background-image'));
 }else if(id==='98-css'){
  const surface=color(declaration(':root','--surface'));
  set('top',surface);set('bottom',surface);set('panel-background',surface);
  set('text',color(declaration(':root','--text-color')));
  const accent=color(declaration(':root','--dialog-blue'));
  set('accent',accent);set('rim',color(declaration(':root','--window-frame')));
  set('shadow',primitive(resolved(declaration('.window','box-shadow')),'box-shadow'));
  set('border','0 solid transparent');set('radius','0px');
  for(const [token,variable] of [['window-frame','--window-frame'],['button-face','--button-face'],['button-shadow','--button-shadow'],['button-highlight','--button-highlight']] as const)set(token,color(declaration(':root',variable)));
  set('track',color(declaration(':root','--button-face')));
  set('progress-fill',accent);
 }else throw Error('Unknown theme provider');
 return out;
}
async function verifiedCss(raw:string,sha256:string){
 const bytes=new TextEncoder().encode(raw);
 if(bytes.length>MAX_BYTES||!bytes.length||!globalThis.crypto?.subtle)return false;
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 return digest===sha256;
}
async function fetchCss(url:string){
 const signal=AbortSignal.timeout(8000);
 const response=await fetch(url,{signal,mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
 if(!response.ok||!response.body)throw Error('Theme download unavailable');
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];
 let count=0;
 try{
  while(true){const {value,done}=await reader.read();if(done)break;
   count+=value.length;if(count>MAX_BYTES){await reader.cancel();throw Error('Theme exceeds size limit');}
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 const bytes=new Uint8Array(count);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
const pending=new Map<ExternalThemeId,Promise<Tokens>>();
async function load(id:ExternalThemeId,win:Window){
 const provider=externalThemeProvider(id)!;
 const key=CACHE_PREFIX+id+':'+provider.sha256;
 let raw:string|null=null;
 try{raw=win.localStorage.getItem(key);}catch{/* optional storage */}
 if(raw&&await verifiedCss(raw,provider.sha256))return extractThemeTokens(id,raw);
 raw=await fetchCss(provider.url);
 if(!await verifiedCss(raw,provider.sha256))throw Error('Theme integrity mismatch');
 const tokens=extractThemeTokens(id,raw);
 try{win.localStorage.setItem(key,raw);}catch{/* in-memory rendering still works */}
 return tokens;
}
function getTheme(id:ExternalThemeId,win:Window){
 const existing=pending.get(id);if(existing)return existing;
 const task=load(id,win);
 pending.set(id,task);
 void task.catch(()=>{if(pending.get(id)===task)pending.delete(id);});
 return task;
}
/** One owner per overlay surface. Pending downloads cannot alter a newer selection. */
export function createExternalThemePlayback(surface:HTMLElement){
 const win=surface.ownerDocument.defaultView;
 let current:unknown,epoch=0,keys:string[]=[],disposed=false;
 const reset=()=>{
  for(const key of keys)surface.style.removeProperty(key);
  keys=[];delete surface.dataset.broadcastProvider;delete surface.dataset.broadcastProviderState;
 };
 return {
  configure(value:unknown){
   if(disposed||value===current)return;
   current=value;const request=++epoch;reset();applyBroadcastFrame(surface,value);
   const provider=externalThemeProvider(value);if(!provider)return;
   surface.dataset.broadcastProvider=String(value);
   surface.dataset.broadcastProviderState='loading';
   if(!win){surface.dataset.broadcastProviderState='fallback';return;}
   void getTheme(value as ExternalThemeId,win).then(tokens=>{
    if(disposed||request!==epoch)return;
    for(const [key,token] of Object.entries(tokens)){surface.style.setProperty(key,token);keys.push(key);}
    surface.dataset.broadcastFrame=String(value);
    surface.dataset.broadcastProviderState='ready';
   },()=>{if(!disposed&&request===epoch)surface.dataset.broadcastProviderState='fallback';});
  },
  dispose(){if(disposed)return;disposed=true;epoch++;reset();applyBroadcastFrame(surface,'original');},
 };
}
