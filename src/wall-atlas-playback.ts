import {prepareBrowserHalfAtlas,type BrowserHalfAtlas} from './browser-half-frames';
import {parseApprovedEmoteSource} from '@myrqyry/chatbus/browser';
import type {OverlayOptions} from './options';
import type {EmoteArtwork} from './chatbus';
import {createEmoteArtwork} from './renderers';
import {createEmoteAtlasRenderer,parseEmoteAtlas,type EmoteAtlasAsset} from './emote-atlas-renderer';

type Quality=OverlayOptions['wallAnimationQuality'];
type Settings=Pick<OverlayOptions,'wallAnimationQuality'|'wallField'|'wallEnter'|'wallExit'>;
function quality(settings:Settings):Quality{
 // Canvas trails and artwork clones require the original image element.
 if(settings.wallField==='recursion'||settings.wallEnter==='echo-print'||settings.wallEnter==='assemble'||settings.wallExit==='shatter')return 'original';
 return settings.wallAnimationQuality;
}
export function createWallAtlasPlayback(root:HTMLElement){
 const doc=root.ownerDocument,win=doc.defaultView;
 let current:Quality='original',generation=0,abort:AbortController|undefined;
 const attempted=new Set<string>(),owned:BrowserHalfAtlas[]=[];
 let queue:string[]=[],busy=false;
 let renderer:ReturnType<typeof createEmoteAtlasRenderer>|undefined,disposed=false;
 const local=doc.location?.protocol==='http:'&&doc.location.hostname==='127.0.0.1';
 const fallback=(art:EmoteArtwork,size:number)=>({element:createEmoteArtwork(art,size)});
 const setState=(state:string)=>{root.dataset.wallAtlasState=state;};
 const release=()=>{generation++;abort?.abort();abort=undefined;renderer?.dispose();renderer=undefined;
  queue=[];attempted.clear();busy=false;delete root.dataset.wallAtlasPrepared;for(const asset of owned.splice(0))asset.dispose();
 };
 const pump=()=>{
  if(busy||!queue.length||current!=='auto-half'||!abort||disposed)return;
  const epoch=generation,source=queue.shift()!,controller=new AbortController(),parent=abort.signal;
  const cancel=()=>controller.abort();parent.addEventListener('abort',cancel,{once:true});
  busy=true;const timer=win!.setTimeout(cancel,8000);
  void prepareBrowserHalfAtlas(doc,source,controller.signal).then(result=>{
   if(disposed||epoch!==generation||controller.signal.aborted||!renderer?.registerAsset(result.asset,true)){result.dispose();return;}
   owned.push(result);root.dataset.wallAtlasPrepared=String(owned.length);
  }).catch(()=>{/* Preserve the original provider image on unsupported data or CORS. */}).finally(()=>{
   win!.clearTimeout(timer);parent.removeEventListener('abort',cancel);
   if(epoch===generation){busy=false;pump();}
  });
 };
 const enqueue=(art:EmoteArtwork)=>{
  if(current!=='auto-half'||!abort||art.animated!==true||art.overlays.length||art.modifiers.length||
    art.provider==='unicode-emoji'||art.provider==='twitch-gif'||attempted.has(art.url)||attempted.size>=16)return;
  const url=parseApprovedEmoteSource(art.url);if(!url||url.search)return;
  attempted.add(art.url);queue.push(art.url);pump();
 };
 async function load(mode:Quality,signal:AbortSignal,epoch:number){
  const response=await fetch('/api/emote-atlases',{signal,credentials:'same-origin',redirect:'error'});
  if(!response.ok)throw Error('Prepared cache unavailable');
  const body=await response.json();
  if(body?.version!==1||!Array.isArray(body.assets)||body.assets.length>128)throw Error('Invalid prepared catalog');
  const accepted:EmoteAtlasAsset[]=[];
  const urls=new Set<string>();
  let pixels=0;
  for(const row of body.assets){
   const manifest=parseEmoteAtlas(row?.manifest);
   if(!manifest||typeof row.sourceUrl!=='string'||row.sourceUrl.length>700||urls.has(row.sourceUrl)||
    typeof row.imagePath!=='string'||!/^\/api\/emote-atlases\/[a-f0-9]{64}$/.test(row.imagePath)||
    (mode==='half'?!manifest.halfFrames:mode==='atlas'?manifest.halfFrames:false)||
    pixels+manifest.width*manifest.height>32*1024*1024||accepted.length>=64)continue;
   if(signal.aborted||epoch!==generation)return;
   const image=doc.createElement('img');image.src=row.imagePath;
   try{
    await new Promise<void>((resolve,reject)=>{
     const cancel=()=>{image.removeAttribute('src');reject(Error('Canceled'));};
     signal.addEventListener('abort',cancel,{once:true});
     if(signal.aborted){cancel();signal.removeEventListener('abort',cancel);return;}
     image.decode().then(resolve,reject).finally(()=>signal.removeEventListener('abort',cancel));
    });
   }catch{continue;}
   if(signal.aborted||epoch!==generation)return;
   if(image.naturalWidth!==manifest.width||image.naturalHeight!==manifest.height)continue;
   accepted.push({sourceUrl:row.sourceUrl,manifest,image});
   urls.add(row.sourceUrl);pixels+=manifest.width*manifest.height;
  }
  if(disposed||signal.aborted||epoch!==generation)return;
  if(!accepted.length){setState('empty');return;}
  renderer=createEmoteAtlasRenderer({document:doc,assets:accepted,staticFrame:mode==='static'});
  setState('ready');
 }
 return {
  renderArtwork(art:EmoteArtwork,size:number){enqueue(art);return renderer?.renderArtwork(art,size)??fallback(art,size);},
  /** Return whether existing wall items must be retired before switching owners. */
  configure(settings:Settings,clear:()=>void){
   if(disposed)return;
   const mode=quality(settings);
   if(mode===current)return;
   clear();release();current=mode;
   if(mode==='original'){setState('original');return;}
   if(mode==='auto-half'){
    if(!win||typeof ImageDecoder==='undefined'||!globalThis.crypto?.subtle){setState('unavailable');return;}
    abort=new AbortController();renderer=createEmoteAtlasRenderer({document:doc,assets:[]});setState('browser');return;
   }
   if(!local||!win){setState('unavailable');return;}
   const controller=new AbortController();abort=controller;const epoch=generation;
   setState('loading');
   const timer=win.setTimeout(()=>controller.abort(),12000);
   void load(mode,controller.signal,epoch).catch(()=>{if(!disposed&&epoch===generation)setState('unavailable');}).finally(()=>{
    win.clearTimeout(timer);
    if(!disposed&&epoch===generation&&root.dataset.wallAtlasState==='loading')setState('unavailable');
   });
  },
  dispose(){if(disposed)return;disposed=true;release();delete root.dataset.wallAtlasState;},
 };
}
