import {prefersReducedMotion,subscribeReducedMotion} from './reduced-motion';
import {outsideWallZone,projectWallSafeZone,wallRectOverlaps,type WallRect} from './wall-exclusion';
import {createResizePool, type ResizePool} from './resize-pool';
/** Single-wall, opt-in physical motion. The collision path owns only the
 * individual CSS translate property; entrance/exit artwork and style filters
 * remain independent. No external physics engine or per-emote RAF loops.
 */
export interface CollisionBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
}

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

/** Velocity exchange + smallest-axis AABB separation. AABB deliberately uses
 * the rendered rectangular footprint, including wide and tall emote art.
 * Sweep-and-prune on X avoids a full pair search for sparse large walls.
 */
export function advanceWallCollisions(
  bodies: CollisionBody[], width: number, height: number, seconds: number, obstacle?:WallRect|null,
): void {
  if (!(width > 0 && height > 0)) return;
  const dt = Number.isFinite(seconds) ? clamp(seconds, 0, 0.05) : 0;
  const avoid=(body:CollisionBody)=>{
    if(!obstacle||!wallRectOverlaps(body,obstacle))return;
    const position=outsideWallZone(body,width,height,obstacle);
    if(!position){body.vx=body.vy=0;return;}
    if(position.x!==body.x)body.vx=Math.sign(position.x-body.x)*Math.abs(body.vx);
    if(position.y!==body.y)body.vy=Math.sign(position.y-body.y)*Math.abs(body.vy);
    body.x=position.x;body.y=position.y;
  };
  for (const body of bodies) {
    if(obstacle){
      contain(body,width,height);avoid(body);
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
    contain(body, width, height);avoid(body);
  }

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
            a.vx = (av + bv - RESTITUTION * (av - bv)) / 2;
            b.vx = (av + bv + RESTITUTION * (av - bv)) / 2;
          }
        } else {
          const direction = (a.y + a.height / 2 <= b.y + b.height / 2) ? 1 : -1;
          a.y -= overlapY * direction * 0.5;
          b.y += overlapY * direction * 0.5;
          if ((a.vy - b.vy) * direction > 0) {
            const av = a.vy, bv = b.vy;
            a.vy = (av + bv - RESTITUTION * (av - bv)) / 2;
            b.vy = (av + bv + RESTITUTION * (av - bv)) / 2;
          }
        }
      }
    }
    for (const body of bodies){contain(body,width,height);avoid(body);}
  }
}

type Tracked = {
  element: HTMLElement;
  body: CollisionBody;
  baseX: number;
  baseY: number;
  ready: boolean;
  geometryDirty: boolean;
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
  let zone:WallRect|null=null;
  let frame: number | undefined;
  let lastTime: number | undefined;
  const stop = () => {
    if (frame !== undefined) win?.cancelAnimationFrame?.(frame);
    frame = undefined;
    lastTime = undefined;
  };
  const reset = () => {
    for (const entry of entries.values()) {
      entry.element.style.translate = '';
      entry.ready = false;
      entry.geometryDirty = true;
    }
  };
  const canRun = () => !disposed && enabled && !prefersReducedMotion(win)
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
        }
      }
      if (entry.ready && entry.body.width > 0 && entry.body.height > 0 && entry.element.style.visibility!=='hidden') ready.push(entry);
    }
    advanceWallCollisions(ready.map(entry => entry.body), rootWidth, rootHeight, elapsed,projectWallSafeZone(zone,rootWidth,rootHeight));
    for (const entry of ready) {
      const dx = entry.body.x - entry.baseX, dy = entry.body.y - entry.baseY;
      entry.element.style.translate = `${dx.toFixed(2)}px ${dy.toFixed(2)}px`;
    }
    if (ready.length || !pool.available) schedule();
    else lastTime = undefined;
  };
  const onPreferenceChange = () => {
    stop();
    if (prefersReducedMotion(win)) reset();
    else { rootDirty = true; schedule(); }
  };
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
      }
      const entry: Tracked = {
        element,
        body: { x: 0, y: 0, width: 0, height: 0, ...vector },
        baseX: 0, baseY: 0, ready: false, geometryDirty: true,
      };
      entries.set(id, entry);
      if (enabled && pool.available) observeEntry(entry);
      if (!pool.available) rootDirty = true;
      schedule();
    },
    relocate(id: string) {
      const entry = entries.get(id);
      if (!entry) return;
      entry.element.style.translate = '';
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
      if (!preserveExitPosition) entry.element.style.translate = '';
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
      stop();
      reset();
      stopObserving();
      entries.clear();
      stopPreference?.();stopPreference=undefined;
    },
  };
}
