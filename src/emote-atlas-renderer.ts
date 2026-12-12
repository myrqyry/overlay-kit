import type {EmoteArtwork} from './chatbus';
import {createEmoteArtwork} from './renderers';
import {prefersReducedMotion,subscribeReducedMotion} from './reduced-motion';
import type {MountedView} from './views';

import {parseEmoteAtlas,type EmoteAtlas} from './emote-atlas';
export {parseEmoteAtlas,type EmoteAtlas,type EmoteAtlasFrame} from './emote-atlas';
export interface EmoteAtlasAsset {
  /** Exact original artwork URL, mapped by trusted local application code. */
  sourceUrl:string;
  manifest:unknown;
  /** Already loaded same-origin PNG. Caller owns loading and persistence. */
  image:HTMLImageElement;
}
export interface EmoteAtlasClock {
  now:()=>number;
  request:(callback:FrameRequestCallback)=>number;
  cancel:(id:number)=>void;
}
type Sprite={element:HTMLElement;scale:number;last:number};
type Group={atlas:EmoteAtlas;url:string;ends:number[];cycles:number;start:number;sprites:Set<Sprite>};
const MAX_ASSETS=64,MAX_PIXELS=32*1024*1024,MAX_SPRITES=512;

/** Opt-in renderer for ordinary Emote Wall paths. One clock per renderer,
 * one phase per active atlas; no automatic fetching, canvas readback or wire changes. */
export function createEmoteAtlasRenderer(options:{document:Document;assets:readonly EmoteAtlasAsset[];clock?:EmoteAtlasClock;staticFrame?:boolean}){
  const doc=options.document,win=doc.defaultView;
  const clock=options.clock??(win?{now:()=>win.performance.now(),request:(fn:FrameRequestCallback)=>win.requestAnimationFrame(fn),cancel:(id:number)=>win.cancelAnimationFrame(id)}:undefined);
  const groups=new Map<string,Group>();
  const active=new Set<Group>();
  let pixels=0,instances=0,pending:number|undefined,disposed=false,detach:(()=>void)|undefined;
  const registerAsset=(asset:EmoteAtlasAsset,ownedBlob=false)=>{
    if(disposed||groups.size>=MAX_ASSETS)return false;
    const atlas=parseEmoteAtlas(asset.manifest),image=asset.image;
    if(!atlas||typeof asset.sourceUrl!=='string'||!asset.sourceUrl||asset.sourceUrl.length>2048||
      groups.has(asset.sourceUrl)||!image.complete||image.naturalWidth!==atlas.width||image.naturalHeight!==atlas.height||
      pixels+atlas.width*atlas.height>MAX_PIXELS)return false;
    let url:URL;
    try{url=new URL(image.currentSrc||image.src,doc.baseURI);}catch{return false;}
    if((url.protocol!=='http:'&&url.protocol!=='https:'&&!(ownedBlob&&url.protocol==='blob:'))||url.origin!==doc.location?.origin||url.username||url.password||
      url.hash||url.href.length>2048)return false;
    let end=0;
    const ends=atlas.frames.map(f=>end+=f.durationMs);
    // GIF loop counts repeat after the initial pass; APNG/WebP count plays.
    const cycles=atlas.loop===0?Infinity:atlas.loop===null?1:atlas.loop+(atlas.sourceFormat==='GIF'?1:0);
    groups.set(asset.sourceUrl,{atlas,url:url.href,ends,cycles,start:0,sprites:new Set()});
    pixels+=atlas.width*atlas.height;return true;
  };
  for(const asset of options.assets.slice(0,MAX_ASSETS))registerAsset(asset);
  let reduced=prefersReducedMotion(win);
  const position=(sprite:Sprite,group:Group,index:number)=>{
    if(sprite.last===index)return;
    sprite.last=index;
    const f=group.atlas.frames[index]!;
    sprite.element.style.backgroundPosition=(-f.x*sprite.scale)+'px '+(-f.y*sprite.scale)+'px';
    sprite.element.dataset.atlasFrame=String(index);
  };
  const update=(group:Group,now:number)=>{
    const elapsed=Math.max(0,now-group.start);
    const finished=elapsed>=group.atlas.durationMs*group.cycles;
    const phase=elapsed%group.atlas.durationMs;
    const index=reduced||options.staticFrame?0:finished?group.ends.length-1:group.ends.findIndex(end=>phase<end);
    for(const sprite of group.sprites)position(sprite,group,Math.max(0,index));
    return !options.staticFrame&&!reduced&&!finished&&group.ends.length>1;
  };
  const cancel=()=>{if(pending!==undefined){clock?.cancel(pending);pending=undefined;}};
  const sync=(now:number)=>{
    let animated=false;
    for(const group of active)if(update(group,now))animated=true;
    if(animated&&pending===undefined&&clock&&!disposed)pending=clock.request(t=>{pending=undefined;sync(t);});
    else if(!animated)cancel();
  };
  const fallback=(art:EmoteArtwork,size:number):MountedView=>({element:createEmoteArtwork(art,size)});
  const renderArtwork=(art:EmoteArtwork,size:number):MountedView=>{
    const group=groups.get(art.url);
    if(disposed||!clock||!group||instances>=MAX_SPRITES||art.animated===false||art.overlays.length||art.modifiers.length||
      art.provider==='unicode-emoji'||art.provider==='twitch-gif'||!Number.isFinite(size)||size<=0||size>240)return fallback(art,size);
    const element=doc.createElement('span');
    element.className='overlay-emote';
    element.dataset.code=art.code;element.dataset.emoteAtlas='true';
    element.setAttribute('role','img');element.setAttribute('aria-label',art.code);
    const scale=size/group.atlas.frameHeight;
    element.style.display='inline-block';element.style.position='relative';
    element.style.height=size+'px';element.style.width=(group.atlas.frameWidth*scale)+'px';
    element.style.verticalAlign='middle';element.style.backgroundRepeat='no-repeat';
    element.style.backgroundImage='url('+JSON.stringify(group.url)+')';
    element.style.backgroundSize=(group.atlas.width*scale)+'px '+(group.atlas.height*scale)+'px';
    const sprite={element,scale,last:-1};
    if(!group.sprites.size){group.start=clock.now();active.add(group);}
    group.sprites.add(sprite);instances++;
    if(instances===1){
      reduced=prefersReducedMotion(win);
      detach=subscribeReducedMotion(win,()=>{
        reduced=prefersReducedMotion(win);
        const now=clock.now();for(const g of active)g.start=now;
        sync(now);
      });
    }
    sync(clock.now());
    return {element,dispose(){
      if(!group.sprites.delete(sprite))return;
      instances--;if(!group.sprites.size)active.delete(group);
      if(!instances){cancel();detach?.();detach=undefined;}
      else sync(clock.now());
    }};
  };
  return {renderArtwork,registerAsset,dispose(){
    if(disposed)return;disposed=true;cancel();detach?.();detach=undefined;
    for(const group of active)group.sprites.clear();
    active.clear();groups.clear();instances=0;
  }};
}
