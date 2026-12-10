import {DEFAULT_WALL_MOTION_MODIFIERS,normalizeWallMotionModifiers,type WallMotionModifiers} from './wall-motion-modifiers';
import {observeSurfaceVisibility} from './obs-visibility';
import {prefersReducedMotion,subscribeReducedMotion} from './reduced-motion';
import {outsideWallZone,projectWallSafeZone,wallRectOverlaps,type WallRect} from './wall-exclusion';
import {createResizePool, type ResizePool} from './resize-pool';
/** Single-wall, opt-in physical motion. The collision path owns only the
 * individual CSS translate/scale properties; entrance/exit artwork and style filters
 * remain independent. No external physics engine or per-emote RAF loops.
 */
export interface CollisionBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  lens?: {z:number;phase:'approach'|'impact'|'slide'|'rebound'|'rest';age:number};
}
export type WallLensMode = 'fling-stick' | 'fling-away' | 'custom';
export type WallPhysicsMode = 'collide' | 'gravity' | WallLensMode;
export const isWallLensMode=(mode:string):mode is WallLensMode=>mode==='fling-stick'||mode==='fling-away'||mode==='custom';
export const isWallPhysicsMode=(mode:string):mode is WallPhysicsMode=>mode==='collide'||mode==='gravity'||isWallLensMode(mode);
const awayFromViewer=(mode:WallLensMode,mods?:Readonly<WallMotionModifiers>)=>mode==='fling-away'||(mode==='custom'&&mods?.wallDepthDirection==='away');
const resetLens=(body:CollisionBody)=>{delete body.lens;};

const RESTITUTION = 0.9;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const contain = (body: CollisionBody, width: number, height: number): void => {
  const maxX = Math.max(0, width - body.width);
  const maxY = Math.max(0, height - body.height);
  if (maxX === 0) { body.x = 0; body.vx = 0; }
  else if (body.x < 0) { body.x = 0; body.vx = Math.abs(body.vx); }
  else if (body.x > maxX) { body.x = maxX; body.vx = -Math.abs(body.vx); }
  if (maxY === 0) { body.y = 0; body.vy = 0; }
  else if (body.y < 0) { body.y = 0; body.vy = Math.abs(body.vy); }
  else if (body.y > maxY) { body.y = maxY; body.vy = -Math.abs(body.vy); }
};

/** A bounded perspective projection: z=-1 is distant, z=0 is the lens.
 * The projected rectangle, not the unscaled artwork, obeys stage bounds. */
export function wallLensProjection(body:CollisionBody,width:number,height:number,obstacle?:WallRect|null,mods?:Readonly<WallMotionModifiers>){
  const lens=body.lens;
  const depth=2.4/(1+7*Math.max(0,-(lens?.z??-1)));
  const progress=mods?.wallDepthDirection==='away'?-(lens?.z??0):1+(lens?.z??-1);
  const approaching=lens?.phase==='approach';
  const elastic=mods?.wallMotionMaterial==='rubber';
  // Custom rubber uses an underdamped deformation; legacy impact stays unchanged.
  const squash=mods
    ? elastic&&(lens?.phase==='impact'||lens?.phase==='rebound')
      ? Math.exp(-lens.age*10)*Math.cos(lens.age*23)
      : elastic&&approaching ? -.12*Math.sin(Math.PI*progress) : 0
    : lens?.phase==='impact'?Math.exp(-lens.age*15):0;
  let sx=depth*(1+.32*squash),sy=depth*(1-.26*squash);
  const fit=Math.min(1,width/Math.max(.01,body.width*sx),height/Math.max(.01,body.height*sy));
  sx*=fit;sy*=fit;
  // A tapered helical trajectory in XY around the Z travel axis. It returns
  // to the original impact point, so no jump at contact.
  const radius=mods?.wallMotionPath==='corkscrew'&&approaching
    ? Math.min(80,Math.min(width,height)*.18,Math.max(18,Math.max(body.width,body.height)*1.4))*Math.sin(Math.PI*progress)
    : 0;
  const angle=progress*Math.PI*4;
  const centerX=body.x+body.width/2+radius*Math.cos(angle),centerY=body.y+body.height/2+radius*Math.sin(angle);
  const rectangle=()=>({x:clamp(centerX-body.width*sx/2,0,Math.max(0,width-body.width*sx)),y:clamp(centerY-body.height*sy/2,0,Math.max(0,height-body.height*sy)),width:body.width*sx,height:body.height*sy});
  let rect=rectangle();
  if(obstacle){
    let legal=outsideWallZone(rect,width,height,obstacle);
    if(!legal){
      const free=Math.max(
        Math.min(obstacle.x/Math.max(.01,rect.width),height/Math.max(.01,rect.height)),
        Math.min((width-obstacle.x-obstacle.width)/Math.max(.01,rect.width),height/Math.max(.01,rect.height)),
        Math.min(width/Math.max(.01,rect.width),obstacle.y/Math.max(.01,rect.height)),
        Math.min(width/Math.max(.01,rect.width),(height-obstacle.y-obstacle.height)/Math.max(.01,rect.height)));
      sx*=clamp(free*.999,0,1);sy*=clamp(free*.999,0,1);
      rect=rectangle();legal=outsideWallZone(rect,width,height,obstacle);
    }
    if(legal)rect={...rect,...legal};
    else {sx=sy=0;rect={...rect,width:0,height:0};}
  }
  return {sx,sy,rect};
}

function advanceLens(body:CollisionBody,width:number,height:number,dt:number,rate:number,mode:WallLensMode,obstacle?:WallRect|null,mods?:Readonly<WallMotionModifiers>){
  const away=awayFromViewer(mode,mods);
  const lens=body.lens??={z:away?0:-1,phase:'approach',age:0};
  body.vx=0;
  if(lens.phase==='approach'){
    const target=away?-1:0;
    const duration=mods?.wallMotionPath==='corkscrew'?.85:.45;
    lens.z=clamp(lens.z+(away?-1:1)*dt*rate/duration,-1,0);
    body.vy=0;
    if(Math.abs(lens.z-target)<=1e-8){lens.z=target;lens.phase=mods?.wallImpact==='bounce'?'rebound':'impact';lens.age=0;}
  }else if(lens.phase==='impact'){
    lens.age+=dt*rate;body.vy=0;
    if(lens.age>=.36){lens.phase='slide';lens.age=0;}
  }else if(lens.phase==='rebound'){
    // Damped Z-axis rebounds, never a lateral bounce or unbounded travel.
    lens.age+=dt*rate;
    const target=away?-1:0;
    const offset=.55*Math.exp(-lens.age*3.8)*Math.abs(Math.sin(lens.age*12));
    lens.z=target+(away?offset:-offset);
    body.vy=0;
    if(lens.age>=1.1){lens.z=target;lens.phase='rest';}
  }else if(lens.phase==='slide'){
    const apparent=away?.65:1;
    body.vy=Math.min(180*rate*apparent,Math.max(0,body.vy)+240*rate*rate*apparent*dt);
    body.y+=body.vy*dt;
    const projected=wallLensProjection(body,width,height,obstacle,mods);
    if(projected.rect.y+projected.rect.height>=height-.01){
      body.y=Math.max(0,height-(body.height+projected.rect.height)/2);body.vy=0;
    }
  }
  body.x=clamp(body.x,0,Math.max(0,width-body.width));
  // A distant decal is smaller than its layout box; its center can travel
  // further down while its projected artwork remains inside the viewport.
  body.y=clamp(body.y,0,Math.max(0,height-body.height*(away?.5:1)));
}

/** Velocity exchange + smallest-axis AABB separation. AABB deliberately uses
 * the rendered rectangular footprint, including wide and tall emote art.
 * Sweep-and-prune on X avoids a full pair search for sparse large walls.
 */
export function advanceWallCollisions(
  bodies: CollisionBody[], width: number, height: number, seconds: number, obstacle?:WallRect|null, mode:WallPhysicsMode='collide', speed=1, modifiers:Readonly<WallMotionModifiers>=DEFAULT_WALL_MOTION_MODIFIERS,
): void {
  if (!(width > 0 && height > 0)) return;
  const dt = Number.isFinite(seconds) ? clamp(seconds, 0, 0.05) : 0;
  const physical=mode!=='collide';
  const rate=Number.isFinite(speed)?clamp(speed,.25,4):1;
  if(isWallLensMode(mode)){
    // Different depths are not a shared 2D collision plane. Lens decals
    // may overlap rather than pushing one another off their impact points.
    for(const body of bodies)advanceLens(body,width,height,dt,rate,mode,obstacle,mode==='custom'?modifiers:undefined);
    return;
  }
  const gravity=420*rate*rate;
  const settle=(body:CollisionBody, floor:boolean)=>{
    if(!physical)return;
    if(floor){
      body.vy=Math.abs(body.vy)<35*rate?0:-Math.abs(body.vy)*.46;
      body.vx*=.72;
      if(Math.abs(body.vx)<5*rate)body.vx=0;
      resetLens(body);
    }
  };
  const bounds=(body:CollisionBody)=>{
    const maxY=Math.max(0,height-body.height);
    const floor=body.y>maxY&&body.vy>=0;
    contain(body,width,height);
    if(floor)settle(body,true);
  };
  const avoid=(body:CollisionBody)=>{
    if(!obstacle||!wallRectOverlaps(body,obstacle))return;
    const position=outsideWallZone(body,width,height,obstacle);
    if(!position){body.vx=body.vy=0;return;}
    if(position.x!==body.x)body.vx=Math.sign(position.x-body.x)*Math.abs(body.vx);
    if(position.y!==body.y)body.vy=Math.sign(position.y-body.y)*Math.abs(body.vy);
    body.x=position.x;body.y=position.y;
  };
  for (const body of bodies) {
    if(physical){
      resetLens(body);
      const grounded=body.y>=Math.max(0,height-body.height)-.01&&body.vy>=0&&body.vy<35*rate;
      body.vy=grounded?0:Math.min(700*rate,body.vy+gravity*dt);
      if(grounded){body.vx*=Math.exp(-5*dt*rate);if(Math.abs(body.vx)<5*rate)body.vx=0;}
    }
    if(obstacle){
      bounds(body);avoid(body);
      // Sweep each axis from the previous legal side so thin zones cannot
      // be tunneled through by a fast-moving sprite.
      const x=body.x,y=body.y;
      body.x+=body.vx*dt;
      if(y<obstacle.y+obstacle.height&&y+body.height>obstacle.y){
        if(x+body.width<=obstacle.x&&body.x+body.width>obstacle.x){body.x=obstacle.x-body.width;body.vx=-Math.abs(body.vx);}
        else if(x>=obstacle.x+obstacle.width&&body.x<obstacle.x+obstacle.width){body.x=obstacle.x+obstacle.width;body.vx=Math.abs(body.vx);}
      }
      body.y+=body.vy*dt;
      if(body.x<obstacle.x+obstacle.width&&body.x+body.width>obstacle.x){
        if(y+body.height<=obstacle.y&&body.y+body.height>obstacle.y){body.y=obstacle.y-body.height;body.vy=-Math.abs(body.vy);}
        else if(y>=obstacle.y+obstacle.height&&body.y<obstacle.y+obstacle.height){body.y=obstacle.y+obstacle.height;body.vy=Math.abs(body.vy);}
      }
    }else{body.x+=body.vx*dt;body.y+=body.vy*dt;}
    bounds(body);avoid(body);
  }

  const restitution=physical ? .35 : RESTITUTION;
  // Two short passes settle most spawn overlaps without persistent impulses.
  for (let pass = 0; pass < 2; pass++) {
    const sorted = [...bodies].sort((a, b) => a.x - b.x);
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i]!;
      for (let j = i + 1; j < sorted.length; j++) {
        const b = sorted[j]!;
        if (b.x >= a.x + a.width) break;
        const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
        if (overlapX <= 0 || overlapY <= 0) continue;

        if (overlapX < overlapY) {
          const direction = (a.x + a.width / 2 <= b.x + b.width / 2) ? 1 : -1;
          a.x -= overlapX * direction * 0.5;
          b.x += overlapX * direction * 0.5;
          if ((a.vx - b.vx) * direction > 0) {
            const av = a.vx, bv = b.vx;
            a.vx = (av + bv - restitution * (av - bv)) / 2;
            b.vx = (av + bv + restitution * (av - bv)) / 2;
          }
        } else {
          const direction = (a.y + a.height / 2 <= b.y + b.height / 2) ? 1 : -1;
          a.y -= overlapY * direction * 0.5;
          b.y += overlapY * direction * 0.5;
          if ((a.vy - b.vy) * direction > 0) {
            const av = a.vy, bv = b.vy;
            a.vy = (av + bv - restitution * (av - bv)) / 2;
            b.vy = (av + bv + restitution * (av - bv)) / 2;
          }
        }
      }
    }
    for (const body of bodies){bounds(body);avoid(body);}
  }
}

type Tracked = {
  id: string;
  element: HTMLElement;
  body: CollisionBody;
  baseX: number;
  baseY: number;
  ready: boolean;
  geometryDirty: boolean;
  needsLaunch: boolean;
  stopResize?: () => void;
};
const hash = (value: string) => {
  let result = 2166136261;
  for (const ch of value) result = Math.imul(result ^ ch.charCodeAt(0), 16777619);
  return result >>> 0;
};
const velocity = (id: string, speed: number) => {
  const angle = ((hash(id + ':angle') % 10000) / 10000) * Math.PI * 2;
  const amount = (55 + hash(id + ':velocity') % 35) * speed;
  return { vx: Math.cos(angle) * amount, vy: Math.sin(angle) * amount };
};

export function createWallCollisions(root: HTMLElement, pool: ResizePool = createResizePool()) {
  const entries = new Map<string, Tracked>();
  let rootWidth = 0, rootHeight = 0, rootDirty = true;
  const win = root.ownerDocument.defaultView;
  let enabled = false;
  let disposed = false;
  let speed = 1;
  let mode:WallPhysicsMode='collide';
  let modifiers:Readonly<WallMotionModifiers>=DEFAULT_WALL_MOTION_MODIFIERS;
  let zone:WallRect|null=null;
  let frame: number | undefined;
  let lastTime: number | undefined;
  const stop = () => {
    if (frame !== undefined) win?.cancelAnimationFrame?.(frame);
    frame = undefined;
    lastTime = undefined;
  };
  const launch=(id:string,body:CollisionBody)=>{
    resetLens(body);
    const v=velocity(id,speed);
    if(isWallLensMode(mode)){
      body.vx=body.vy=0;
      body.lens={z:awayFromViewer(mode,modifiers)?0:-1,phase:'approach',age:0};
    }else if(mode==='gravity'){
      body.vx=v.vx*.6;body.vy=-Math.abs(v.vy)*.4;
    }else Object.assign(body,v);
  };
  const reset = () => {
    for (const entry of entries.values()) {
      entry.element.style.translate = '';
      entry.element.style.scale = '';
      entry.element.style.zIndex = '';
      entry.ready = false;
      entry.geometryDirty = true;
      resetLens(entry.body);
      if(mode!=='collide')entry.needsLaunch=true;
    }
  };
  const canRun = () => !disposed && enabled && visibility.visible() && !prefersReducedMotion(win)
    && entries.size > 0
    && typeof win?.requestAnimationFrame === 'function';
  const schedule = () => {
    if (!canRun() || frame !== undefined || (!rootDirty && !(rootWidth > 0 && rootHeight > 0))) return;
    frame = win!.requestAnimationFrame(tick);
  };
  const tick = (time: number) => {
    frame = undefined;
    if (!canRun()) return;
    if (rootDirty || !pool.available) {
      rootWidth = root.clientWidth;
      rootHeight = root.clientHeight;
      rootDirty = false;
    }
    if (!(rootWidth > 0 && rootHeight > 0)) { lastTime = undefined; return; }
    const elapsed = lastTime === undefined ? 1 / 60 : (time - lastTime) / 1000;
    lastTime = time;
    const ready: Tracked[] = [];
    for (const entry of entries.values()) {
      if (!entry.element.isConnected && root.isConnected) continue;
      // Layout is sampled only when a resize or explicit relocation invalidates
      // the cached geometry. Read all changed bodies before writing translates.
      // Older hosts without ResizeObserver retain the previous polling behavior.
      if (entry.geometryDirty || !pool.available) {
        entry.geometryDirty = false;
        entry.body.width = entry.element.offsetWidth;
        entry.body.height = entry.element.offsetHeight;
        if (entry.body.width > 0 && entry.body.height > 0 && !entry.ready) {
          entry.baseX = entry.element.offsetLeft;
          entry.baseY = entry.element.offsetTop;
          entry.body.x = entry.baseX;
          entry.body.y = entry.baseY;
          entry.ready = true;
          if(entry.needsLaunch){launch(entry.id,entry.body);entry.needsLaunch=false;}
        }
      }
      if (entry.ready && entry.body.width > 0 && entry.body.height > 0 && entry.element.style.visibility!=='hidden') ready.push(entry);
    }
    const obstacle=projectWallSafeZone(zone,rootWidth,rootHeight);
    advanceWallCollisions(ready.map(entry => entry.body), rootWidth, rootHeight, elapsed,obstacle,mode,speed,modifiers);
    for (const entry of ready) {
      const {body,element}=entry;
      let dx=body.x-entry.baseX,dy=body.y-entry.baseY;
      if(isWallLensMode(mode)){
        const {sx,sy,rect}=wallLensProjection(body,rootWidth,rootHeight,obstacle,mode==='custom'?modifiers:undefined);
        dx=rect.x+rect.width/2-body.width/2-entry.baseX;
        dy=rect.y+rect.height/2-body.height/2-entry.baseY;
        element.style.scale=`${sx.toFixed(4)} ${sy.toFixed(4)}`;
        // Keep foreground decals below the standalone cue layer (z-index 12).
        element.style.zIndex=String(Math.round(10*(1+(body.lens?.z??-1))));
      }
      element.style.translate = `${dx.toFixed(2)}px ${dy.toFixed(2)}px`;
    }
    if (ready.length || !pool.available) schedule();
    else lastTime = undefined;
  };
  const onPreferenceChange = () => {
    stop();
    if (prefersReducedMotion(win)) reset();
    else { rootDirty = true; schedule(); }
  };
  const visibility = observeSurfaceVisibility(root.ownerDocument, () => { stop(); rootDirty = true; schedule(); });
  let stopPreference: (()=>void)|undefined;
  let stopRootResize: (() => void) | undefined;
  const observeEntry = (entry: Tracked) => {
    entry.stopResize = pool.subscribe([entry.element], () => {
      entry.geometryDirty = true;
      schedule();
    });
  };
  const stopObserving = () => {
    stopRootResize?.();
    stopRootResize = undefined;
    for (const entry of entries.values()) {
      entry.stopResize?.();
      entry.stopResize = undefined;
    }
  };

  return {
    track(id: string, element: HTMLElement) {
      if (disposed) return;
      const vector = velocity(id, speed);
      const previous = entries.get(id);
      if (previous) {
        previous.stopResize?.();
        previous.element.style.translate = '';
        previous.element.style.scale = '';
        previous.element.style.zIndex = '';
      }
      const entry: Tracked = {
        id,element,
        body: { x: 0, y: 0, width: 0, height: 0, ...vector },
        baseX: 0, baseY: 0, ready: false, geometryDirty: true, needsLaunch:mode!=='collide',
      };
      if(enabled&&isWallLensMode(mode)&&!prefersReducedMotion(win)){const away=awayFromViewer(mode,modifiers);element.style.scale=away?'2.4':'.3';element.style.zIndex=away?'10':'0';}
      entries.set(id, entry);
      if (enabled && pool.available) observeEntry(entry);
      if (!pool.available) rootDirty = true;
      schedule();
    },
    relocate(id: string) {
      const entry = entries.get(id);
      if (!entry) return;
      entry.element.style.translate = '';
      entry.element.style.scale = '';
      entry.element.style.zIndex = '';
      entry.ready = false;
      entry.geometryDirty = true;
      if (!pool.available) rootDirty = true;
      schedule();
    },
    untrack(id: string, preserveExitPosition = false) {
      const entry = entries.get(id);
      if (!entry) return;
      // Expiring visuals keep their last physical position until the separate
      // artwork exit completes. Moderation/removal clears the transform.
      if (!preserveExitPosition) {entry.element.style.translate = '';entry.element.style.scale = '';entry.element.style.zIndex = '';}
      entry.stopResize?.();
      entries.delete(id);
      if (!entries.size) stop();
    },
    setSafeZone(next:WallRect|null){zone=next;rootDirty=true;schedule();},
    setSpeed(nextSpeed: number) {
      const next = clamp(Number.isFinite(nextSpeed) ? nextSpeed : 1, 0.25, 4);
      if (next === speed) return;
      for (const entry of entries.values()) {
        entry.body.vx *= next / speed;
        entry.body.vy *= next / speed;
      }
      speed = next;
    },
    setModifiers(patch:Partial<WallMotionModifiers>){
      if(disposed)return;
      const next=normalizeWallMotionModifiers({...modifiers,...patch});
      if(next.wallMotionPath===modifiers.wallMotionPath&&next.wallDepthDirection===modifiers.wallDepthDirection&&next.wallMotionMaterial===modifiers.wallMotionMaterial&&next.wallImpact===modifiers.wallImpact)return;
      modifiers=next;
      if(mode==='custom'){stop();reset();schedule();}
    },
    setMode(next:WallPhysicsMode){
      if(mode===next||disposed)return;
      mode=next;stop();reset();
      for(const [id,entry] of entries){entry.needsLaunch=next!=='collide';if(next==='collide')launch(id,entry.body);}
      schedule();
    },
    setEnabled(next: boolean) {
      if (disposed || enabled === next) return;
      enabled = next;
      stopPreference?.();
      stopPreference=next?subscribeReducedMotion(win,onPreferenceChange):undefined;
      stop();
      reset();
      // Do not add even a passive resize observer to default CSS paths.
      rootDirty = true;
      if (next && pool.available) {
        stopRootResize = pool.subscribe([root], () => { rootDirty = true; schedule(); });
        for (const entry of entries.values()) observeEntry(entry);
      } else stopObserving();
      schedule();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      visibility.dispose();
      stop();
      reset();
      stopObserving();
      entries.clear();
      stopPreference?.();stopPreference=undefined;
    },
  };
}
