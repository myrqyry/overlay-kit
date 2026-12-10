/** Test-only subset of the normalized chat display contract; no new transport. */
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {fromChatbus,type ChatbusMessage,type DisplayMessage} from '../../../src/chatbus';
import {parseNativePresentation,type NativePresentation} from './native-presentation';
declare const __BLITZ_BUNDLED_ARTWORK__: Record<string,string>|undefined;
const artwork=new Map(Object.entries(typeof __BLITZ_BUNDLED_ARTWORK__!=='undefined'?__BLITZ_BUNDLED_ARTWORK__:
 Object.fromEntries(['badge','smile','heart','hat'].map(name=>['https://fixture.invalid/'+name+'.svg','data:image/svg+xml;base64,'+readFileSync(resolve(import.meta.dirname,'../../..','public/assets',name+'.svg')).toString('base64')]))));
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const text=(s:string)=>escape([...s].slice(0,512).join(''));
export type ArtworkLookup=(url:string|undefined)=>string|undefined;
export function renderSnapshot(rows:readonly DisplayMessage[],lookup?:ArtworkLookup,style:NativePresentation=parseNativePresentation()):string{
  let remaining=0;
  const img=(url:string|undefined,alt:string,kind:string)=>{let src=url&&artwork.get(url);if(!src){const candidate=lookup?.(url);if(candidate&&/^data:image\/(?:png|webp);base64,[A-Za-z0-9+/=]+$/.test(candidate)&&candidate.length<=4200&&candidate.length<=remaining){src=candidate;remaining-=candidate.length;}}return src?`<img class="${kind}" src="${src}" alt="${text(alt)}">`:text(alt);};

  if(rows.length>16)throw new RangeError('fixture row limit');
  const keys=new Set<string>();
  for(const row of rows){
    if(!row.id||[...row.id].length>512||keys.has(row.id))throw new RangeError('fixture identity must be unique and bounded');
    keys.add(row.id);
  }
  return `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}html,body{margin:0;background:transparent;color:#fff;font:${style.font}px sans-serif}
.panel{position:absolute;left:${style.responsive?"3%":"20px"};top:20px;width:${style.responsive?"94%":"440px"};display:grid;gap:${style.gap}px}
.row{display:flex;align-items:center;height:64px;gap:12px;padding:8px;background:rgba(40,80,120,${style.opacity===50?".5":style.opacity/100});border-radius:10px;overflow:hidden}
.badge{width:32px;height:32px;flex:0 0 32px}.name{font-weight:bold}.body{display:flex;align-items:center;gap:6px;height:28px}.emote{width:28px;height:28px;flex:0 0 28px}.content{flex:1;min-width:0;overflow:hidden}.body span{white-space:nowrap}
</style></head><body><div class="panel">${rows.map(m=>{remaining=8400;return `<div class="row" data-id="${text(m.id)}">${m.user.badges.slice(0,1).map(b=>img(b.url,b.name,'badge')).join('')}<div class="content"><div class="name" style="color:${/^#[0-9a-f]{6}$/i.test(m.user.color??'')?m.user.color:'#80e8b0'}">${text(m.user.name)}</div><div class="body">${m.parts.slice(0,8).map(p=>p.type==='emote'?img(p.emote.url,p.emote.code,'emote'):`<span>${text(p.text)}</span>`).join('')}</div></div></div>`;}).join('')}</div></body></html>`;
}
export function buildFixtureMessages(){
 const row=(id:string,name:string,color:string,body:string,emote:string):DisplayMessage=>fromChatbus({id,timestamp:0,platform:'twitch',user:{username:name,color,badges:[{id:'moderator',name:'Moderator',url:'https://fixture.invalid/badge.svg'}]},fragments:[{type:'text',text:body},{type:'emote',text:emote,emote:{id:emote,code:emote,url:`https://fixture.invalid/${emote}.svg`}}]});
 const a=row('a','Mira','#80e8b0','Hello café!','smile'), b=row('b','Nori','#f5b070','こんにちは','heart'), c=row('c','Jules','#b9aaff','A <literal> message','hat'), d=row('d','Sol','#79c9ff','New message','heart');
 return {a,b,c,d};
}
export function buildSnapshots(){
 const {a,b,c,d}=buildFixtureMessages();
 return [[a,b,c],[a,b,c,d],[a,c,d],[]].map((rows,i)=>({stage:i,ids:rows.map(r=>r.id),html:renderSnapshot(rows)}));
}
if(typeof __BLITZ_BUNDLED_ARTWORK__==='undefined'&&process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const target=resolve(process.argv[2]);mkdirSync(target,{recursive:true});for(const {stage,html} of buildSnapshots())writeFileSync(resolve(target,`stage-${stage}.html`),html);
}
