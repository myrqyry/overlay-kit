import {observeSurfaceVisibility} from './obs-visibility';
import {createResizePool} from './resize-pool';
import {createAvatarMascotRenderer} from './avatar-mascots';
import {wrapAvatarSpeech} from './avatar-speech';
import {createAvatarCelebrationGate,AVATAR_CELEBRATION_MS,type AvatarCelebrationKind} from './avatar-celebrations';
import {prefersReducedMotion,subscribeReducedMotion} from './reduced-motion';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {drawAvatarSprite,avatarHeadOffset} from './avatar-species';
import {createAvatarImageCache} from './avatar-image-cache';
import type { DisplayMessage } from './chatbus';
import {createAvatarWorld, type AvatarWorldOptions, type ViewerAvatar,type AvatarAccessory} from './avatar-world';

export interface AvatarSceneOptions extends AvatarWorldOptions {
  expressive?:boolean;
  /** Explicit trusted local registry ID. Never resolved from chat or remote code. */
  mascot?:string;
  layeredDepth?:boolean;
  socialCelebrations?:boolean;
  celebrationClock?:()=>number;
  roleAccessories?:boolean;
  viewerColors?:boolean;
  thoughtArtwork?:boolean;
  imageFactory?:()=>HTMLImageElement;
  size?:number;
  showNames?:boolean;
  palette?:{background:string;foreground:string;accent:string}|null;
}
const celebrationColors:Record<AvatarCelebrationKind,readonly string[]>={
  raid:['#ffd479','#ff9c97','#a7e8db'],
  subscription:['#a7e8db','#f9e9bb','#ffd479'],
  cheer:['#e0b5ff','#b6d8ef','#ffd479'],
  'hype-train':['#ffd479','#e0b5ff','#a7e8db'],
};
const pixel=(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,color:string)=>{
  ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
};

/** Grid-local props fit the existing sprite bounds and mirror with the body. */
function drawAccessory(ctx:CanvasRenderingContext2D,accessory:AvatarAccessory){
  switch(accessory){
    case 'crown':
      pixel(ctx,-10,-44,20,9,'#513a25');pixel(ctx,-9,-43,18,7,'#f4cb58');
      for(const x of [-9,-2,5])pixel(ctx,x,-44,4,4,'#f4cb58');
      pixel(ctx,-2,-40,4,3,'#ec716e');break;
    case 'shield':
      pixel(ctx,-26,-22,12,13,'#243845');pixel(ctx,-25,-21,10,9,'#82bce0');
      pixel(ctx,-23,-12,6,3,'#82bce0');pixel(ctx,-21,-20,2,8,'#e7f4fc');
      pixel(ctx,-24,-17,8,2,'#e7f4fc');break;
    case 'gem':
      pixel(ctx,-5,-43,10,10,'#573a75');pixel(ctx,-3,-44,6,13,'#573a75');
      pixel(ctx,-3,-42,6,8,'#df94f2');pixel(ctx,-5,-40,10,4,'#df94f2');
      pixel(ctx,-2,-42,2,3,'#ffedff');break;
    case 'scarf':
      pixel(ctx,-17,-11,34,5,'#3b5551');pixel(ctx,-16,-10,32,3,'#6fd2aa');
      pixel(ctx,10,-8,7,7,'#6fd2aa');pixel(ctx,10,-3,7,2,'#3b5551');break;
  }
}

export function avatarSpritePose(actor:Pick<ViewerAvatar,'id'|'face'|'activity'>,time:number){
  let phase=0;
  for(let i=0;i<actor.id.length;i++)phase=(Math.imul(31,phase)+actor.id.charCodeAt(i))>>>0;
  const walking=actor.activity==='wander'||actor.activity==='greet'||actor.activity==='dance';
  return {face:actor.face,stride:walking?(Math.floor((time+phase%360)/180)%2?2:-2):0,
    closedEyes:actor.activity==='rest'||(actor.activity==='idle'&&(time+phase%3000)%3000<110)};
}

/**
 * Keep the complete creature, largest speech bubble, and name within a short or narrow source.
 * The world uses normalized coordinates; this is a renderer-only viewport projection.
 */
export function avatarPlacement(
  actor:Pick<ViewerAvatar,'x'>&Partial<Pick<ViewerAvatar,'departure'|'depth'>>,
  viewport:{width:number;height:number},
  options:{size:number;showNames:boolean;thoughtArtwork?:boolean;speechBubbles?:boolean;layeredDepth?:boolean},
) {
  const width=Math.max(1,viewport.width),height=Math.max(1,viewport.height);
  const showNames=options.showNames && height>=32 && width>=36;
  const bottomReserve=showNames?32:Math.min(9,height*.25);
  const requested=Math.max(18,options.size);
  // Headroom covers a jump, a thought bubble and movement bob.
  const reserve=options.speechBubbles?2:options.thoughtArtwork?1.8:1.55;
  const size=Math.min(requested,width/2.15,Math.max(.5,(height-bottomReserve-8)/(reserve+(options.layeredDepth?.35:0))));
  const margin=size*1.06; // speech bubble is up to 112px wide on the 54px sprite grid
  const start=Math.max(margin,Math.min(width-margin,actor.x*width));
  const departure=actor.departure;
  const end=departure?.direction===-1?-margin-8:width+margin+8;
  const x=departure?.phase==='walk'?start+(end-start)*departure.progress:start;
  const depth=Number.isFinite(actor.depth)?Math.max(0,Math.min(1,actor.depth!)):1;
  const band=options.layeredDepth?Math.min(24,size*.35):0;
  const ground=height-bottomReserve-(1-depth)*band;
  return {x,ground,size,showNames,margin};
}

/** Keep ground depth stable while foregrounding visible activity. Does not
 * mutate the world snapshot or let admission/LRU order decide equal depths. */
export function orderAvatarDepth<T extends Pick<ViewerAvatar,'id'|'depth'|'hop'|'thought'>>(actors:T[],enabled:boolean):T[]{
  if(!enabled)return actors;
  const priority=(a:T)=>a.thought?2:a.hop>0?1:0;
  return [...actors].sort((a,b)=>priority(a)-priority(b)||a.depth-b.depth||(a.id<b.id?-1:a.id>b.id?1:0));
}

/** No transport, timers, or global state; a scene owns exactly one RAF and canvas. */
export function createAvatarScene(root:HTMLElement,options:AvatarSceneOptions={}) {
  const world=createAvatarWorld(options);
  const celebrationGate=createAvatarCelebrationGate(options.celebrationClock);
  let socialCelebrations=options.socialCelebrations===true;
  const win=root.ownerDocument.defaultView;
  let reduced=false;
  let unsubscribeMotion:()=>void=()=>{};
  const cancelSocial=()=>world.cancelCelebration();
  function configureSocial(enabled:boolean){
    unsubscribeMotion();unsubscribeMotion=()=>{};
    socialCelebrations=enabled;
    if(!enabled){cancelSocial();return;}
    reduced=prefersReducedMotion(win);
    if(reduced)cancelSocial();
    unsubscribeMotion=subscribeReducedMotion(win,()=>{reduced=prefersReducedMotion(win);if(reduced)cancelSocial();});
  }
  configureSocial(socialCelebrations);
  const canvas=document.createElement('canvas');
  canvas.dataset.avatarScene='true';
  canvas.setAttribute('aria-label','Viewer avatars');
  canvas.style.cssText='display:block;width:100%;height:100%;background:transparent;';
  root.append(canvas);
  const ctx=canvas.getContext('2d');
  const mascot=createAvatarMascotRenderer(canvas,options.mascot);
  let raf:number|undefined,last:number|undefined;
  let disposed=false,width=0,height=0,dpr=1,painted=false;
  const resizePool=createResizePool();
  let viewportDirty=true;
  const stopResize=resizePool.subscribe([root],()=>{viewportDirty=true;});
  let size=options.size??54;
  let expressive=options.expressive===true,thoughtArtwork=options.thoughtArtwork===true,speechBubbles=options.speechBubbles===true;
  let layeredDepth=options.layeredDepth===true;
  let roleAccessories=options.roleAccessories===true,viewerColors=options.viewerColors===true;
  const images=createAvatarImageCache(96,options.imageFactory);
  let showNames=options.showNames!==false,palette=options.palette??null;
  // Text dimensions are independent of the creature transform. Keep the
  // original font/layout and drawing commands; avoid measuring unchanged text
  // every frame. Bound historical labels even during viewer churn.
  const textWidths = new Map<string,number>();
  const speechLayouts=new Map<string,{id:string|null;text:string;lines:string[];width:number}>();
  const clearTextWidths = () => {textWidths.clear();speechLayouts.clear();};
  const fonts = root.ownerDocument.fonts;
  fonts?.addEventListener('loadingdone',clearTextWidths);
  fonts?.addEventListener('loadingerror',clearTextWidths);
  function textWidth(font:string,label:string) {
    const key=font+'\0'+label;
    const cached=textWidths.get(key);
    if(cached!==undefined)return cached;
    if(!ctx)return 0;
    const width=ctx.measureText(label).width;
    if(textWidths.size>=256)textWidths.delete(textWidths.keys().next().value!);
    textWidths.set(key,width);
    return width;
  }
  function resize() {
    const scale=Math.min(window.devicePixelRatio||1,2);
    // Reading layout after another view's DOM writes can force synchronous
    // layout. Only measure after resize invalidation or a DPR change.
    if(resizePool.available&&!viewportDirty&&scale===dpr)return;
    const w=Math.max(1,root.clientWidth),h=Math.max(1,root.clientHeight);
    viewportDirty=false;
    if(w===width&&h===height&&scale===dpr)return;
    width=w;height=h;dpr=scale;
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  }
  function drawCreature(actor:ViewerAvatar,t:number) {
    if(!ctx)return;
    const placement=avatarPlacement(actor,{width,height},{size,showNames,thoughtArtwork,speechBubbles,layeredDepth});
    const {x,ground,showNames:drawNames}=placement;
    const s=placement.size;
    const lift=actor.hop*s*1.8;
    const bob=actor.activity==='dance'?Math.sin(t*.022+actor.x*11)*3:actor.activity==='wander'||actor.activity==='greet'?Math.sin(t*.016+actor.x*11)*2:0;
    const bottom=ground-lift-bob;
    ctx.save();
    // Contact shadow and environmental presence, without an opaque stage.
    ctx.globalAlpha=.26;ctx.fillStyle='#101c26';ctx.beginPath();
    ctx.ellipse(x,ground+2,s*.31*Math.max(.45,1-actor.hop),s*.065,0,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha=1;
    ctx.translate(Math.round(x),Math.round(bottom));
    ctx.scale(s/54,s/54);
    const pose=expressive||actor.command||actor.departure?avatarSpritePose(actor,t):{face:1,stride:0,closedEyes:false};
    const directional=expressive||actor.command==='greet'||actor.departure?.phase==='walk';
    if(directional){ctx.save();ctx.scale(pose.face,1);}
    const bodyColor=viewerColors&&actor.chatColor?actor.chatColor:actor.color;
    const gaze=expressive&&!pose.closedEyes?2:0;
    const hand=actor.celebration?2+Math.sin(actor.celebration.elapsedMs*.025)*5:actor.activity==='wave'||actor.activity==='dance'?2+Math.sin(t*.025)*5:actor.activity==='greet'?Math.sin(t*.014)*4:0;
    const spritePose={stride:pose.stride,closedEyes:pose.closedEyes,gaze,hand};
    if(!mascot.active||!mascot.draw(ctx,{species:actor.species,color:bodyColor,pose:spritePose,activity:actor.activity,timeMs:t}))drawAvatarSprite(ctx,actor.species,bodyColor,spritePose);
    if(roleAccessories&&actor.accessory){
      const offset=(actor.accessory==='crown'||actor.accessory==='gem')?avatarHeadOffset(actor.species):0;
      if(offset){ctx.save();ctx.translate(0,offset);}
      drawAccessory(ctx,actor.accessory);
      if(offset)ctx.restore();
    }
    if(directional)ctx.restore(); // Direction affects the sprite, never lettering or artwork.
    // Three grid-local particles per participating actor, computed from the
    // shared phase, without allocating particle objects or another RAF.
    if(actor.celebration){
      const phase=actor.celebration.elapsedMs/AVATAR_CELEBRATION_MS;
      const colors=celebrationColors[actor.celebration.kind];
      for(let i=0;i<3;i++){
        const x=(i-1)*(10+phase*12),y=-45-Math.sin(Math.PI*phase)*(7+i%2*6)+phase*7;
        ctx.globalAlpha=1-phase;pixel(ctx,x,y,3,3,colors[i]!);
      }
      ctx.globalAlpha=1;
    }
    if(actor.activity==='rest'){
      ctx.strokeStyle=palette?.accent??'#dae5ee';ctx.lineWidth=2;ctx.font='11px monospace';
      ctx.fillStyle=palette?.accent??'#dae5ee';ctx.fillText('z',19,-41);
    }
    if(actor.thought&&actor.thoughtKind==='speech'&&speechBubbles){
      const font='bold 10px system-ui';ctx.font=font;
      let layout=speechLayouts.get(actor.id);
      if(!layout||layout.id!==actor.thoughtId||layout.text!==actor.thought){
        const lines=wrapAvatarSpeech(actor.thought,label=>ctx!.measureText(label).width);
        layout={id:actor.thoughtId,text:actor.thought,lines,width:Math.min(112,Math.max(20,...lines.map(line=>ctx!.measureText(line).width+12)))};
        speechLayouts.set(actor.id,layout);
      }
      const h=layout.lines.length*12+8,by=-48-h;
      ctx.fillStyle=palette?.background??'rgba(23,30,37,.90)';ctx.beginPath();ctx.roundRect(-layout.width/2,by,layout.width,h,6);ctx.fill();
      ctx.beginPath();ctx.moveTo(-4,-49);ctx.lineTo(0,-44);ctx.lineTo(4,-49);ctx.closePath();ctx.fill();
      ctx.fillStyle=palette?.foreground??'#f9ebde';ctx.textAlign='center';ctx.textBaseline='middle';
      layout.lines.forEach((line,i)=>ctx!.fillText(line,0,by+10+i*12,layout!.width-12));
    }else if(actor.thought&&actor.thoughtKind!=='speech'){
      const art=thoughtArtwork&&actor.thoughtUrl?images.get(actor.thoughtUrl):undefined;
      let drawn=false;
      if(art){
        const ratio=Math.min(30/art.naturalWidth,30/art.naturalHeight);
        const w=art.naturalWidth*ratio,h=art.naturalHeight*ratio;
        const by=-78;
        ctx.fillStyle=palette?.background??'rgba(23,30,37,.90)';ctx.beginPath();ctx.roundRect(-w/2-5,by,w+10,34,7);ctx.fill();
        try{ctx.drawImage(art,-w/2,by+(34-h)/2,w,h);drawn=true;}catch{/* Loading/decoding race: retain the text fallback. */}
      }
      if(!drawn){
        const label=actor.thought.slice(0,18);
        ctx.font='bold 10px system-ui';const w=Math.min(112,textWidth('bold 10px system-ui',label)+18);
        const bx=-w/2,by=-68;
        ctx.fillStyle=palette?.background??'rgba(23,30,37,.90)';ctx.beginPath();ctx.roundRect(bx,by,w,20,7);ctx.fill();
        ctx.fillStyle=palette?.foreground??'#f9ebde';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText(label,0,by+10,w-8);
      }
    }
    ctx.restore();
    if(drawNames){
      ctx.font='600 11px system-ui';ctx.textAlign='center';ctx.textBaseline='top';
      if(palette){
        const label=actor.name.slice(0,20),w=Math.min(width-2,placement.margin*2,textWidth('600 11px system-ui',label)+10);
        ctx.fillStyle=palette.background;ctx.beginPath();ctx.roundRect(x-w/2,ground+6,w,18,5);ctx.fill();
        ctx.fillStyle=palette.foreground;ctx.fillText(label,x,ground+9,Math.max(1,w-6));return;
      }
      ctx.shadowColor='rgba(0,0,0,.95)';ctx.shadowBlur=4;
      ctx.fillStyle='#f6f4ec';ctx.fillText(actor.name.slice(0,20),x,ground+9,Math.min(width-2,placement.margin*2));
      ctx.shadowBlur=0;
    }
  }
  function stop(){
    if(raf!==undefined)cancelAnimationFrame(raf);
    raf=undefined;last=undefined;viewportDirty=true;
  }
  function clearPixels(){
    if(ctx&&painted){
      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.clearRect(0,0,width,height);
    }
    painted=false;
  }
  function reconcile(){
    if(disposed)return;
    if(!world.size){stop();clearPixels();images.clear();speechLayouts.clear();return;}
    if(!visibility.visible()){cancelSocial();stop();return;}
    if(raf===undefined)raf=requestAnimationFrame(frame);
  }
  function frame(time:number) {
    raf=undefined;
    if(disposed||!visibility.visible()||!world.size){reconcile();return;}
    resize();
    if(last!==undefined)world.step(Math.min(time-last,50));
    last=time;
    paint(time);
    reconcile();
  }
  function paint(time:number){
    if(!ctx)return;
    const actors=world.snapshot();
    if(speechLayouts.size){
      const active=new Set(actors.filter(a=>a.thoughtKind==='speech').map(a=>a.id));
      for(const id of speechLayouts.keys())if(!active.has(id))speechLayouts.delete(id);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,width,height);
    for(const actor of orderAvatarDepth(actors,layeredDepth))drawCreature(actor,time);
    painted=true;
  }
  function repaintModerated(){
    speechLayouts.clear();
    if(!visibility.visible())clearPixels();
    else if(painted&&world.size)paint(last??0);
    reconcile();
  }
  const visibility=observeSurfaceVisibility(root.ownerDocument,reconcile);
  return {
    receive(message:DisplayMessage,allowCommands=true,allowSpeech=true){world.receive(message,allowCommands,allowSpeech);reconcile();},
    celebrate(){world.celebrate();reconcile();},
    receiveSignal(signal:SocialSignalV1,allowTest=false){
      if(disposed||!socialCelebrations)return false;
      const kind=celebrationGate.accept(signal,allowTest);
      if(!kind||reduced||!visibility.visible())return false;
      const started=world.celebrateSocial(kind);reconcile();return started;
    },
    removeMessage(messageId:string){if(world.removeMessage(messageId))repaintModerated();},
    removeUser(target:{sourceId?:string;userId?:string;username?:string}){world.removeUser(target);repaintModerated();},
    removeSource(sourceId:string){world.removeSource(sourceId);repaintModerated();},
    configure(patch:AvatarSceneOptions){
      if(disposed)return;
      if(patch.mascot!==undefined)mascot.select(patch.mascot);
      if(patch.socialCelebrations!==undefined&&patch.socialCelebrations!==socialCelebrations)configureSocial(patch.socialCelebrations);
      if(patch.expressive!==undefined)expressive=patch.expressive;
      if(patch.layeredDepth!==undefined)layeredDepth=patch.layeredDepth;
      if(patch.roleAccessories!==undefined)roleAccessories=patch.roleAccessories;
      if(patch.viewerColors!==undefined)viewerColors=patch.viewerColors;
      if(patch.thoughtArtwork!==undefined){thoughtArtwork=patch.thoughtArtwork;if(!thoughtArtwork)images.clear();}
      if(patch.size!==undefined)size=patch.size;
      if(patch.showNames!==undefined)showNames=patch.showNames;
      if(patch.palette!==undefined)palette=patch.palette;
      if(patch.speechBubbles!==undefined&&patch.speechBubbles!==speechBubbles){speechBubbles=patch.speechBubbles;world.configure(patch);repaintModerated();return;}
      world.configure(patch);reconcile();
    },
    clear(){world.clear();celebrationGate.clear();images.clear();clearTextWidths();reconcile();},
    snapshot:world.snapshot,
    dispose(){if(disposed)return;disposed=true;stopResize();unsubscribeMotion();celebrationGate.clear();stop();visibility.dispose();world.dispose();mascot.dispose();images.clear();clearTextWidths();fonts?.removeEventListener('loadingdone',clearTextWidths);fonts?.removeEventListener('loadingerror',clearTextWidths);canvas.remove();},
  };
}
