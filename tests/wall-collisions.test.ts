import { afterEach, describe, expect, it, vi } from 'vitest';
import { advanceWallCollisions, wallLensProjection, createWallCollisions, type CollisionBody } from '../src/wall-collisions';
import { createEmoteWall } from '../src/views';
import { DEFAULT_OPTIONS, normalizeOptions, readOptions, writeOptions, OPTION_DEFINITIONS, isOptionApplicable } from '../src/options';
import type { DisplayMessage } from '../src/chatbus';

const packet=(id:string):DisplayMessage=>({
  id, timestamp:1, user:{name:id,badges:[]},
  parts:[{type:'emote',emote:{id,code:'Wide',url:'/wide.svg',overlays:[{code:'layer',url:'/layer.svg'}],modifiers:[]}}],
});
const body=(x:number,y:number,vx:number,vy:number,width=28,height=28):CollisionBody=>({x,y,vx,vy,width,height});
const originalRaf=globalThis.requestAnimationFrame;
const originalCancel=globalThis.cancelAnimationFrame;
afterEach(()=>{
  vi.unstubAllGlobals();vi.restoreAllMocks();vi.useRealTimers();
  globalThis.requestAnimationFrame=originalRaf;
  globalThis.cancelAnimationFrame=originalCancel;
});

function frameClock(){
  let id=0;
  const pending=new Map<number,FrameRequestCallback>();
  const cancel=vi.fn((n:number)=>{pending.delete(n);});
  vi.stubGlobal('requestAnimationFrame',(callback:FrameRequestCallback)=>{pending.set(++id,callback);return id;});
  vi.stubGlobal('cancelAnimationFrame',cancel);
  return{
    pending:()=>pending.size,
    cancel,
    step(time:number){const tasks=[...pending.values()];pending.clear();for(const task of tasks)task(time);},
  };
}

describe('deterministic collision solver',()=>{
  it('rebounds at all edges, respecting actual rectangular width/height',()=>{
    const a=body(78,2,120,-80,30,20);
    advanceWallCollisions([a],100,80,.05);
    expect(a.x).toBe(70);
    expect(a.vx).toBeLessThan(0);
    expect(a.y).toBe(0);
    expect(a.vy).toBeGreaterThan(0);
  });
  it('separates overlapping sprites and exchanges closing velocities',()=>{
    const a=body(30,20,60,0,30,20),b=body(61,20,-60,0,30,20);
    advanceWallCollisions([a,b],200,100,.05);
    expect(a.x+a.width).toBeLessThanOrEqual(b.x+.01);
    expect(a.vx).toBeLessThan(0);
    expect(b.vx).toBeGreaterThan(0);
    expect(a.y).toBe(20);
    expect(b.y).toBe(20);
  });
  it('handles coincident starts, tiny viewports, nonsquare art, and long time gaps without NaNs',()=>{
    const bodies=[
      body(0,0,30,50,50,15),body(0,0,-10,-60,23,45),body(0,0,3,7,55,55),
    ];
    for(let i=0;i<50;i++)advanceWallCollisions(bodies,40,30,60);
    for(const a of bodies){
      expect(Number.isFinite(a.x+a.y+a.vx+a.vy)).toBe(true);
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.y).toBeGreaterThanOrEqual(0);
      expect(a.x).toBeLessThanOrEqual(Math.max(0,40-a.width));
      expect(a.y).toBeLessThanOrEqual(Math.max(0,30-a.height));
    }
  });
  it('is deterministic from the same bodies and inputs',()=>{
    const first=[body(30,30,60,20),body(48,38,-35,-22),body(100,110,-5,7)];
    const second=first.map(x=>({...x}));
    for(let n=0;n<30;n++){
      advanceWallCollisions(first,300,200,1/60);
      advanceWallCollisions(second,300,200,1/60);
    }
    expect(second).toEqual(first);
  });
});

describe('emote wall collision path and lifecycle',()=>{
  it('roundtrips an opt-in Collision motion through wall URLs and manifest, without changing default motion',()=>{
    expect(DEFAULT_OPTIONS.motion).toBe('float');
    const normalized=normalizeOptions({...DEFAULT_OPTIONS,motion:'collide',wallSpeed:1.75});
    expect(normalized.motion).toBe('collide');
    const url=writeOptions(normalized,'wall');
    expect(url).toContain('motion=collide');
    expect(readOptions('?'+url,'wall').motion).toBe('collide');
    expect(writeOptions(normalized,'chat')).not.toContain('motion=');
    expect(OPTION_DEFINITIONS.find(x=>x.key==='motion')?.choices)
      .toContainEqual({value:'collide',label:'Collision'});
  });

  it('advances collision entities using compositor translate with preserved layered artwork',()=>{
    const clock=frameClock();
    const root=document.createElement('div');
    Object.defineProperties(root,{clientWidth:{value:400},clientHeight:{value:280}});
    const wall=createEmoteWall(root,{motion:'collide',maxActive:3,ttlMs:60000,
      wallStyle:'cut-paper',wallColor:'soft',wallFinish:'halo',wallEnter:'pop'});
    wall.receive(packet('first'));
    wall.receive(packet('second'));
    const items=Array.from(root.querySelectorAll<HTMLElement>('.overlay-wall-item'));
    expect(items).toHaveLength(2);
    for(const item of items){
      Object.defineProperties(item,{offsetWidth:{value:50},offsetHeight:{value:45}});
    }
    wall.configure({spawn:'full'}); // dimension-aware positioning and tracking
    clock.step(0);
    clock.step(16);
    expect(items[0]!.dataset.motion).toBe('collide');
    expect(items[0]!.style.translate).toMatch(/px.*px/);
    expect(items[0]!.querySelectorAll('[data-overlay-layer]')).toHaveLength(1);
    expect(items[0]!.querySelector('.overlay-wall-visual')?.getAttribute('data-wall-enter')).toBe('pop');
    expect(root.dataset.wallStyle).toBe('cut-paper');
    expect(root.dataset.wallColor).toBe('soft');
    expect(root.dataset.wallFinish).toBe('halo');
    expect(clock.pending()).toBe(1);
    wall.dispose();
    expect(clock.pending()).toBe(0);
    expect(items[0]!.style.translate).toBe('');
    expect(root.childElementCount).toBe(0);
  });

  it('preserves one loop while enabled, transitions to other paths/constellation and back without residual translate',()=>{
    const clock=frameClock();
    const root=document.createElement('div');
    Object.defineProperties(root,{clientWidth:{value:400},clientHeight:{value:280}});
    const wall=createEmoteWall(root,{motion:'float',maxActive:3,ttlMs:60000});
    wall.receive(packet('first'));
    const item=root.firstElementChild as HTMLElement;
    Object.defineProperties(item,{offsetWidth:{value:50},offsetHeight:{value:45}});
    expect(clock.pending()).toBe(0); // unchanged default CSS path has no physics RAF
    wall.configure({motion:'collide',wallSpeed:2});
    expect(item.dataset.motion).toBe('collide');
    clock.step(16);
    clock.step(32);
    expect(item.style.translate).not.toBe('');
    expect(clock.pending()).toBe(1);
    wall.configure({wallField:'constellation'});
    expect(item.dataset.motion).toBe('still');
    expect(item.style.translate).toBe('');
    expect(clock.pending()).toBe(0);
    wall.configure({wallField:'none'});
    clock.step(48);
    expect(clock.pending()).toBe(1);
    wall.configure({motion:'orbit'});
    expect(item.dataset.motion).toBe('orbit');
    expect(item.style.translate).toBe('');
    expect(clock.pending()).toBe(0);
    wall.configure({motion:'collide'});
    clock.step(64);
    expect(clock.pending()).toBe(1);
    wall.removeMessage('first');
    expect(clock.pending()).toBe(0);
    wall.dispose();
  });


  it('holds the last collision position through natural exit instead of snapping to spawn',()=>{
    vi.useFakeTimers();
    const clock=frameClock();
    const root=document.createElement('div');
    Object.defineProperties(root,{clientWidth:{value:400},clientHeight:{value:240}});
    const wall=createEmoteWall(root,{motion:'collide',ttlMs:100,wallExit:'fade',wallExitMs:400});
    wall.receive(packet('expiring'));
    const item=root.querySelector<HTMLElement>('[data-wall-item]')!;
    Object.defineProperties(item,{offsetWidth:{value:60},offsetHeight:{value:48}});
    wall.configure({spawn:'full'});
    clock.step(16);
    clock.step(32);
    const position=item.style.translate;
    expect(position).not.toBe('');
    vi.advanceTimersByTime(100);
    expect(item.querySelector('.overlay-wall-visual')?.getAttribute('data-wall-phase')).toBe('exiting');
    expect(item.style.translate).toBe(position);
    expect(clock.pending()).toBe(0);
    const visual=item.querySelector('.overlay-wall-visual')!;
    const finished=new Event('animationend',{bubbles:true});
    Object.defineProperty(finished,'animationName',{value:'wall-out-fade'});
    visual.dispatchEvent(finished);
    expect(root.childElementCount).toBe(0);
    wall.dispose();
    expect(clock.pending()).toBe(0);
  });

  it('halts on reduced motion and resumes when the preference changes; no orphaned frame',()=>{
    const clock=frameClock();
    let reduced=false;
    let change:((event:Event)=>void)|undefined;
    vi.stubGlobal('matchMedia',()=>({
      get matches(){return reduced;},
      addEventListener(_key:string,fn:(event:Event)=>void){change=fn;},
      removeEventListener:vi.fn(),
    }));
    const root=document.createElement('div');
    Object.defineProperties(root,{clientWidth:{value:300},clientHeight:{value:200}});
    const field=createWallCollisions(root);
    const item=document.createElement('div');
    Object.defineProperties(item,{offsetWidth:{value:40},offsetHeight:{value:40},offsetLeft:{value:30},offsetTop:{value:30}});
    root.append(item);
    field.track('a',item);
    field.setEnabled(true);
    clock.step(16);
    expect(clock.pending()).toBe(1);
    reduced=true;change?.(new Event('change'));
    expect(clock.pending()).toBe(0);
    expect(item.style.translate).toBe('');
    reduced=false;change?.(new Event('change'));
    expect(clock.pending()).toBe(1);
    field.dispose();
    expect(clock.pending()).toBe(0);
  });
});

it('reads geometry only on invalidation, including delayed artwork, resize and relocation',()=>{
  const clock=frameClock();
  let notify:ResizeObserverCallback;
  const observed=new Set<Element>();
  class Observer {
    constructor(callback:ResizeObserverCallback){notify=callback;}
    observe(element:Element){observed.add(element);}
    unobserve(element:Element){observed.delete(element);}
    disconnect(){observed.clear();}
  }
  vi.stubGlobal('ResizeObserver',Observer);
  let reads=0,rootWidth=400,artWidth=0,left=20;
  const root=document.createElement('div'), item=document.createElement('div');
  const read=(value:()=>number)=>({get(){reads++;return value();}});
  Object.defineProperties(root,{clientWidth:read(()=>rootWidth),clientHeight:read(()=>200)});
  Object.defineProperties(item,{offsetWidth:read(()=>artWidth),offsetHeight:read(()=>40),offsetLeft:read(()=>left),offsetTop:read(()=>20)});
  root.append(item);
  const field=createWallCollisions(root);
  const resize=(target:Element)=>notify!([{target} as ResizeObserverEntry],{} as ResizeObserver);
  try{
    field.track('one',item);
    expect(observed.size).toBe(0);
    field.setEnabled(true);
    expect(observed).toEqual(new Set([root,item]));
    clock.step(16);
    expect(item.style.translate).toBe('');
    artWidth=80;resize(item);clock.step(32);
    expect(item.style.translate).not.toBe('');
    const initialReads=reads;
    for(let n=3;n<20;n++)clock.step(n*16);
    expect(reads).toBe(initialReads);
    rootWidth=100;resize(root);clock.step(320);
    expect(reads).toBeGreaterThan(initialReads);
    expect(Number.parseFloat(item.style.translate)+left).toBeLessThanOrEqual(20.01);
    left=0;field.relocate('one');clock.step(336);
    const relocatedReads=reads;
    clock.step(352);
    expect(reads).toBe(relocatedReads);
    field.untrack('one');
    expect(observed.has(item)).toBe(false);
    expect(clock.pending()).toBe(0);
    field.setEnabled(false);
    expect(observed.size).toBe(0);
  }finally{field.dispose();}
});

describe('gravity and sticky-wall physics',()=>{
  it('accelerates downward, rebounds with energy loss, and settles on the floor',()=>{
    const a=body(40,20,0,0,30,20);
    advanceWallCollisions([a],200,160,.05,null,'gravity');
    expect(a.vy).toBeGreaterThan(0);
    expect(a.y).toBeGreaterThan(20);
    let rebound=false;
    for(let i=0;i<360;i++){
      advanceWallCollisions([a],200,160,1/60,null,'gravity');
      if(a.vy<0)rebound=true;
      expect(a.y).toBeLessThanOrEqual(140);
    }
    expect(rebound).toBe(true);
    expect(a.y).toBeCloseTo(140,1);
    expect(Math.abs(a.vy)).toBeLessThan(1);
  });
  it('rushes along depth, splats in place on the lens, holds and slides downward',()=>{
    const a=body(85,25,0,0,30,20);
    advanceWallCollisions([a],400,300,.05,null,'fling-stick');
    expect(a.lens?.z).toBeLessThan(0);
    const initial=wallLensProjection(a,400,300,null);
    expect(initial.sx).toBeLessThan(.5);
    for(let i=0;i<9;i++)advanceWallCollisions([a],400,300,.05,null,'fling-stick');
    expect(a.lens?.z).toBe(0);
    expect(a.lens?.phase).toBe('impact');
    const impact=wallLensProjection(a,400,300,null);
    expect(impact.sx).toBeGreaterThan(2);
    expect(impact.sx).toBeGreaterThan(impact.sy);
    expect(a.x).toBeCloseTo(85,1);
    const y=a.y;
    for(let i=0;i<4;i++)advanceWallCollisions([a],400,300,.05,null,'fling-stick');
    expect(a.y).toBeCloseTo(y,1);
    for(let i=0;i<30;i++)advanceWallCollisions([a],400,300,.05,null,'fling-stick');
    expect(a.lens?.phase).toBe('slide');
    expect(a.x).toBeCloseTo(85,1);
    expect(a.y).toBeGreaterThan(y+20);
    const projected=wallLensProjection(a,400,300,null);
    expect(projected.rect.y+projected.rect.height).toBeLessThanOrEqual(300.01);
  });
  it('keeps physical modes outside the camera exclusion and within actual sprite bounds',()=>{
    const obstacle={x:70,y:55,width:45,height:40};
    for(const mode of ['gravity','fling-stick'] as const){
      const a=body(90,10,0,240,25,25);
      for(let i=0;i<100;i++){
        advanceWallCollisions([a],200,160,.05,obstacle,mode);
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.y).toBeLessThanOrEqual(135);
        const r=mode==='fling-stick'?wallLensProjection(a,200,160,obstacle).rect:a;
        expect(r.x<115&&r.x+r.width>70&&r.y<95&&r.y+r.height>55).toBe(false);
      }
    }
  });
  it('selects both paths through the existing manifest and switches without another frame owner',()=>{
    const clock=frameClock();
    const root=document.createElement('div');
    Object.defineProperties(root,{clientWidth:{value:400},clientHeight:{value:280}});
    const wall=createEmoteWall(root,{motion:'gravity',maxActive:3,ttlMs:60000});
    try{
      for(const motion of ['gravity','fling-stick'] as const){
        expect(readOptions('?'+writeOptions(normalizeOptions({...DEFAULT_OPTIONS,motion}),'wall'),'wall').motion).toBe(motion);
      }
      wall.receive(packet('physics'));
      const item=root.querySelector<HTMLElement>('[data-wall-item]')!;
      Object.defineProperties(item,{offsetWidth:{value:50},offsetHeight:{value:40},offsetLeft:{value:100},offsetTop:{value:20}});
      clock.step(16);clock.step(32);
      expect(item.style.translate).not.toBe('');
      expect(clock.pending()).toBe(1);
      wall.configure({motion:'fling-stick'});
      clock.step(48);clock.step(64);
      expect(item.dataset.motion).toBe('fling-stick');
      expect(Number.parseFloat(item.style.scale)).toBeLessThan(1);
      expect(Number.parseInt(item.style.zIndex)).toBeGreaterThanOrEqual(0);
      expect(Number.parseInt(item.style.zIndex)).toBeLessThan(12);
      expect(clock.pending()).toBe(1);
      wall.configure({motion:'still'});
      expect(item.style.scale).toBe('');
      expect(item.style.zIndex).toBe('');
      expect(item.style.translate).toBe('');
      expect(clock.pending()).toBe(0);
    }finally{wall.dispose();}
  });
});

describe('reverse depth fling',()=>{
  it('starts in the foreground, recedes along Z, sticks to the back plane and slides down',()=>{
    const a=body(85,45,0,0,30,20);
    advanceWallCollisions([a],400,300,.01,null,'fling-away');
    expect(wallLensProjection(a,400,300).sx).toBeGreaterThan(1.5);
    const center=a.x+a.width/2;
    for(let i=0;i<10;i++)advanceWallCollisions([a],400,300,.05,null,'fling-away');
    expect(a.lens?.z).toBe(-1);
    expect(a.lens?.phase).toBe('impact');
    expect(wallLensProjection(a,400,300).sx).toBeLessThan(.5);
    expect(a.x+a.width/2).toBe(center);
    const y=a.y;
    for(let i=0;i<4;i++)advanceWallCollisions([a],400,300,.05,null,'fling-away');
    expect(a.y).toBe(y);
    for(let i=0;i<180;i++)advanceWallCollisions([a],400,300,.05,null,'fling-away');
    expect(a.lens?.phase).toBe('slide');
    const rect=wallLensProjection(a,400,300).rect;
    expect(rect.y+rect.height).toBeCloseTo(300,1);
    expect(a.x+a.width/2).toBe(center);
  });
  it('round-trips the reverse direction and resets existing sprites when flipped',()=>{
    const settings=normalizeOptions({...DEFAULT_OPTIONS,motion:'fling-away'});
    expect(readOptions('?'+writeOptions(settings,'wall'),'wall').motion).toBe('fling-away');
    expect(DEFAULT_OPTIONS.motion).toBe('float');
    const clock=frameClock();
    const root=document.createElement('div');
    Object.defineProperties(root,{clientWidth:{value:400},clientHeight:{value:280}});
    const wall=createEmoteWall(root,{motion:'fling-stick',maxActive:3,ttlMs:60000});
    try{
      wall.receive(packet('reverse'));
      const item=root.querySelector<HTMLElement>('[data-wall-item]')!;
      Object.defineProperties(item,{offsetWidth:{value:50},offsetHeight:{value:40},offsetLeft:{value:100},offsetTop:{value:80}});
      clock.step(16);clock.step(32);
      expect(Number.parseFloat(item.style.scale)).toBeLessThan(1);
      wall.configure({motion:'fling-away'});
      clock.step(48);
      expect(Number.parseFloat(item.style.scale)).toBeGreaterThan(1.5);
      expect(clock.pending()).toBe(1);
      wall.configure({motion:'still'});
      expect(item.style.scale).toBe('');
      expect(item.style.zIndex).toBe('');
      expect(clock.pending()).toBe(0);
    }finally{wall.dispose();}
  });
});

describe('custom wall motion modifiers',()=>{
  const custom={wallMotionPath:'corkscrew',wallDepthDirection:'toward',wallMotionMaterial:'rubber',wallImpact:'stick'} as const;
  it('round-trips each independent modifier and preserves the default legacy path',()=>{
    const defaults=normalizeOptions({motion:'custom'});
    expect(defaults).toMatchObject({...custom,wallSpeed:1});
    for(const key of Object.keys(custom) as (keyof typeof custom)[]){
      expect(isOptionApplicable(key,defaults)).toBe(true);
      expect(isOptionApplicable(key,DEFAULT_OPTIONS)).toBe(false);
    }
    expect(isOptionApplicable('wallDistance',defaults)).toBe(false);
    const input=normalizeOptions({...defaults,wallMotionPath:'straight',wallDepthDirection:'away',wallMotionMaterial:'rigid',wallImpact:'bounce'});
    expect(readOptions('?'+writeOptions(input,'wall'),'wall')).toMatchObject({motion:'custom',wallMotionPath:'straight',wallDepthDirection:'away',wallMotionMaterial:'rigid',wallImpact:'bounce'});
    expect(DEFAULT_OPTIONS.motion).toBe('float');
  });
  it('travels around a two-axis helix during the depth approach and sticks at the original center',()=>{
    const a=body(180,130,0,0,40,30);
    const points=[];
    for(let i=0;i<17;i++){
      advanceWallCollisions([a],500,400,.05,null,'custom',1,custom);
      points.push(wallLensProjection(a,500,400,null,custom));
    }
    const xs=points.map(p=>p.rect.x+p.rect.width/2),ys=points.map(p=>p.rect.y+p.rect.height/2);
    expect(Math.min(...xs)).toBeLessThan(190);
    expect(Math.max(...xs)).toBeGreaterThan(210);
    expect(Math.min(...ys)).toBeLessThan(135);
    expect(Math.max(...ys)).toBeGreaterThan(155);
    expect(a.lens?.phase).toBe('impact');
    const hit=points.at(-1)!;
    expect(hit.sx).toBeGreaterThan(hit.sy*1.4);
    expect(hit.rect.x+hit.rect.width/2).toBeCloseTo(200,1);
    const y=a.y;
    for(let i=0;i<4;i++)advanceWallCollisions([a],500,400,.05,null,'custom',1,custom);
    expect(a.y).toBe(y);
    for(let i=0;i<40;i++)advanceWallCollisions([a],500,400,.05,null,'custom',1,custom);
    expect(a.y).toBeGreaterThan(y+20);
  });
  it('recombines straight, away, rigid and bounce without sticky hold',()=>{
    const mods={wallMotionPath:'straight',wallDepthDirection:'away',wallMotionMaterial:'rigid',wallImpact:'bounce'} as const;
    const a=body(180,130,0,0,40,30);
    advanceWallCollisions([a],500,400,.05,null,'custom',1,mods);
    const start=wallLensProjection(a,500,400,null,mods);
    expect(start.sx).toBeGreaterThan(1);
    for(let i=0;i<8;i++)advanceWallCollisions([a],500,400,.05,null,'custom',1,mods);
    expect(a.lens?.z).toBe(-1);
    const hit=wallLensProjection(a,500,400,null,mods);
    expect(hit.sx).toBeCloseTo(hit.sy,5);
    advanceWallCollisions([a],500,400,.05,null,'custom',1,mods);
    expect(a.lens?.z).toBeGreaterThan(-1);
    for(let i=0;i<50;i++)advanceWallCollisions([a],500,400,.05,null,'custom',1,mods);
    expect(a.lens?.z).toBe(-1);
    expect(a.y).toBe(130);
  });
  it('updates the custom direction in place and releases all transforms on mode change',()=>{
    const clock=frameClock();
    const root=document.createElement('div');
    Object.defineProperties(root,{clientWidth:{value:500},clientHeight:{value:400}});
    const wall=createEmoteWall(root,{motion:'custom',...custom,ttlMs:60000});
    try{
      wall.receive(packet('custom'));
      const item=root.querySelector<HTMLElement>('[data-wall-item]')!;
      Object.defineProperties(item,{offsetWidth:{value:50},offsetHeight:{value:40},offsetLeft:{value:180},offsetTop:{value:130}});
      clock.step(16);clock.step(32);
      expect(Number.parseFloat(item.style.scale)).toBeLessThan(1);
      wall.configure({wallDepthDirection:'away',wallMotionPath:'straight',wallMotionMaterial:'rigid',wallImpact:'bounce'});
      clock.step(48);
      expect(Number.parseFloat(item.style.scale)).toBeGreaterThan(1.5);
      expect(clock.pending()).toBe(1);
      wall.configure({motion:'still'});
      expect(item.style.scale).toBe('');
      expect(item.style.translate).toBe('');
      expect(item.style.zIndex).toBe('');
      expect(clock.pending()).toBe(0);
    }finally{wall.dispose();}
  });
});

it('keeps every custom combination bounded and deterministic around a reserved camera region',()=>{
  const obstacle={x:125,y:70,width:115,height:90};
  for(const wallMotionPath of ['straight','corkscrew'] as const)
  for(const wallDepthDirection of ['toward','away'] as const)
  for(const wallMotionMaterial of ['rigid','rubber','gelatin','clay','paper'] as const)
  for(const wallImpact of ['stick','bounce'] as const){
    const mods={wallMotionPath,wallDepthDirection,wallMotionMaterial,wallImpact};
    const a=body(110,65,0,0,64,40),b={...a};
    for(let i=0;i<110;i++){
      for(const sprite of [a,b])advanceWallCollisions([sprite],320,240,.05,obstacle,'custom',1,mods);
      const p=wallLensProjection(a,320,240,obstacle,mods),r=p.rect;
      expect(p).toEqual(wallLensProjection(b,320,240,obstacle,mods));
      expect(r.x).toBeGreaterThanOrEqual(0);expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x+r.width).toBeLessThanOrEqual(320.001);expect(r.y+r.height).toBeLessThanOrEqual(240.001);
      expect(r.width>0&&r.height>0&&r.x<240&&r.x+r.width>125&&r.y<160&&r.y+r.height>70).toBe(false);
    }
    expect(a.lens?.phase).toBe(wallImpact==='stick'?'slide':'rest');
  }
});

describe('composable depth motion sequence',()=>{
  const base={wallMotionPath:'straight',wallDepthDirection:'toward',wallMotionMaterial:'rubber',wallImpact:'stick'} as const;
  it('round-trips independent travel timing, acceleration, contact and resting choices',()=>{
    const options=normalizeOptions({motion:'custom',wallMotionPath:'arc',wallApproachMs:1000,wallMotionEase:'accelerate',wallContactMs:600,wallRest:'adhere'});
    expect(readOptions(writeOptions(options,'wall'),'wall')).toMatchObject({wallMotionPath:'arc',wallApproachMs:1000,wallMotionEase:'accelerate',wallContactMs:600,wallRest:'adhere'});
    expect(DEFAULT_OPTIONS).toMatchObject({wallApproachMs:0,wallMotionEase:'linear',wallContactMs:360,wallRest:'auto'});
  });
  it('accelerates through depth, holds contact for the configured time, then adheres',()=>{
    const mods={...base,wallApproachMs:1000,wallMotionEase:'accelerate',wallContactMs:600,wallRest:'adhere'} as const;
    const a=body(180,130,0,0,40,30);
    const step=(n:number)=>{for(let i=0;i<n;i++)advanceWallCollisions([a],500,400,.05,null,'custom',1,mods);};
    step(10);expect(a.lens?.z).toBeCloseTo(-.75,5);
    step(10);expect(a.lens?.phase).toBe('impact');
    step(10);expect(a.lens?.phase).toBe('impact');
    step(3);expect(a.lens?.phase).toBe('rest');
    step(40);expect(a.y).toBe(130);
  });
  it('allows rubber rebounds followed by a sliding sticker rather than fixed resting',()=>{
    const mods={...base,wallImpact:'bounce',wallRest:'slide'} as const;
    const a=body(180,130,0,0,40,30);
    for(let i=0;i<80;i++)advanceWallCollisions([a],500,400,.05,null,'custom',1,mods);
    expect(a.lens?.phase).toBe('slide');expect(a.y).toBeGreaterThan(150);
  });
  it('supports a curved arc and zigzag path ending at the same contact center',()=>{
    for(const wallMotionPath of ['arc','zigzag'] as const){
      const mods={...base,wallMotionPath,wallApproachMs:1000} as const;
      const a=body(180,130,0,0,40,30);
      const centers:number[][]=[];
      for(let i=0;i<20;i++){
        advanceWallCollisions([a],500,400,.05,null,'custom',1,mods);
        const {rect}=wallLensProjection(a,500,400,null,mods);
        centers.push([rect.x+rect.width/2,rect.y+rect.height/2]);
      }
      expect(centers.some(([x,y])=>Math.hypot(x!-200,y!-145)>10)).toBe(true);
      expect(centers.at(-1)![0]).toBeCloseTo(200,2);expect(centers.at(-1)![1]).toBeCloseTo(145,2);
    }
  });
});

it('ships motion-only recipes with canonical settings and no appearance or admission changes',async()=>{
 const {WALL_MOTION_RECIPES,applyWallMotionRecipe}=await import('../src/wall-motion-recipes');
 expect(WALL_MOTION_RECIPES.map(r=>r.id)).toEqual(['rubber-meteor','sticker-bomb','arcade-ricochet','deep-space','jelly-drop','clay-splat','paper-ball']);
 const current=normalizeOptions({wallSize:77,wallMax:9,wallTtl:17,wallStyle:'cut-paper',wallField:'recursion',wallIgnoredUsers:'test'});
 for(const recipe of WALL_MOTION_RECIPES){
  const next=applyWallMotionRecipe(current,recipe);
  expect(next).toMatchObject(recipe.settings);
  expect(next).toMatchObject({wallSize:77,wallMax:9,wallTtl:17,wallStyle:'cut-paper',wallIgnoredUsers:'test',motion:'custom',wallField:'none'});
  expect(readOptions(writeOptions(next,'wall'),'wall')).toEqual(next);
 }
});

describe('physical material responses',()=>{
 const base={wallMotionPath:'straight',wallDepthDirection:'toward',wallImpact:'stick',wallRest:'adhere',wallContactMs:100} as const;
 const sample=(material:'gelatin'|'clay'|'paper',seconds:number,impact:'stick'|'bounce'='stick')=>{
  const mods={...base,wallMotionMaterial:material,wallImpact:impact} as const;
  const a=body(180,130,0,0,40,30);
  for(let i=0;i<9+Math.round(seconds/.05);i++)advanceWallCollisions([a],500,400,.05,null,'custom',1,mods);
  return {a,...wallLensProjection(a,500,400,null,mods)};
 };
 it('persists each new material in the URL and normalizes unsupported values',()=>{
  for(const wallMotionMaterial of ['gelatin','clay','paper'] as const){
   const settings=normalizeOptions({motion:'custom',wallMotionMaterial});
   expect(readOptions(writeOptions(settings,'wall'),'wall').wallMotionMaterial).toBe(wallMotionMaterial);
  }
  expect(normalizeOptions({wallMotionMaterial:'unknown'} as any).wallMotionMaterial).toBe('rubber');
 });
 it('gelatin oscillates after contact even after the hold ends, then recovers',()=>{
  const at=sample('gelatin',0),middle=sample('gelatin',.25),later=sample('gelatin',.5),done=sample('gelatin',3);
  expect(at.sx).toBeGreaterThan(at.sy*1.5);
  expect(middle.a.lens?.phase).toBe('rest');
  expect(middle.sy).toBeGreaterThan(middle.sx);
  expect(later.sx).toBeGreaterThan(later.sy);
  expect(done.sx).toBeCloseTo(2.4,2);expect(done.sy).toBeCloseTo(2.4,2);
 });
 it('clay permanently flattens rather than oscillating or returning to its original shape',()=>{
  const at=sample('clay',0),done=sample('clay',3);
  expect(at.sx).toBeGreaterThan(2.4);expect(at.sy).toBeLessThan(2.4);
  expect(done.sx).toBeGreaterThan(2.4);expect(done.sy).toBeLessThan(1.9);
  expect(done.a.y).toBe(130);
 });
 it('paper compresses both axes and retains a compact folded footprint',()=>{
  const at=sample('paper',0),done=sample('paper',3);
  expect(at.sx).toBeLessThan(2.4);expect(at.sy).toBeLessThan(2.4);
  expect(done.sx).toBeLessThan(2.4);expect(done.sy).toBeLessThan(2.4);
  expect(done.sx).not.toBeCloseTo(done.sy,2);
 });
 it('material-specific depth rebounds remain independent of the impact choice',()=>{
  const gel=sample('gelatin',.15,'bounce'),clay=sample('clay',.15,'bounce'),paper=sample('paper',.15,'bounce');
  expect(gel.a.lens?.z).toBeLessThan(clay.a.lens!.z);
  expect(paper.a.lens?.z).toBeLessThan(0);
  expect(sample('gelatin',.15,'stick').a.lens?.z).toBe(0);
 });
});

describe('interactive physical fields',()=>{
 const mods={wallMotionPath:'straight',wallDepthDirection:'toward',wallMotionMaterial:'rigid',wallImpact:'stick'} as const;
 const pair=()=>[body(100,100,0,0),body(220,100,0,0)];
 const step=(b:CollisionBody[],mode:import('../src/wall-force-fields').PhysicalWallField,n=1,field={wallFieldStrength:1,wallFieldRadius:240})=>{
  for(let i=0;i<n;i++)advanceWallCollisions(b,600,400,.05,null,mode,1,mods,field);
 };
 it('attracts and repels neighbors in opposite directions, respecting radius and strength',()=>{
  const attract=pair(),repel=pair(),far=pair(),strong=pair();
  step(attract,'magnetic');step(repel,'repel');step(far,'magnetic',1,{wallFieldStrength:1,wallFieldRadius:60});step(strong,'magnetic',1,{wallFieldStrength:2,wallFieldRadius:240});
  expect(attract[0]!.vx).toBeGreaterThan(0);expect(attract[1]!.vx).toBeLessThan(0);
  expect(repel[0]!.vx).toBeLessThan(0);expect(repel[1]!.vx).toBeGreaterThan(0);
  expect(far[0]!.vx).toBe(0);expect(strong[0]!.vx).toBeGreaterThan(attract[0]!.vx);
 });
 it('rotates sprites around the stage center without gravity',()=>{
  const b=[body(100,186,0,0),body(472,186,0,0)];
  step(b,'vortex',4);
  expect(b[0]!.vy).toBeLessThan(0);expect(b[1]!.vy).toBeGreaterThan(0);
  expect(b[0]!.vx).toBeGreaterThan(0);expect(b[1]!.vx).toBeLessThan(0);
 });
 it('cohesion closes gaps but preserves distinct bodies',()=>{
  const b=pair();step(b,'cohesion',70);
  expect(Math.abs(b[1]!.x-b[0]!.x)).toBeLessThan(100);
  expect(Math.abs(b[1]!.x-b[0]!.x)).toBeGreaterThan(20);
 });
 it('roundtrips fields and only shows force controls for physical fields',()=>{
  for(const wallField of ['magnetic','repel','vortex','cohesion'] as const){
   const o=normalizeOptions({wallField,wallFieldStrength:1.5,wallFieldRadius:180});
   expect(readOptions(writeOptions(o,'wall'),'wall')).toMatchObject({wallField,wallFieldStrength:1.5,wallFieldRadius:180});
   expect(isOptionApplicable('wallFieldStrength',o)).toBe(true);
  }
  expect(isOptionApplicable('wallFieldStrength',DEFAULT_OPTIONS)).toBe(false);
 });
 it('uses one wall loop, replaces CSS motion and restores it when disabled',()=>{
  const clock=frameClock();const root=document.createElement('div');
  Object.defineProperties(root,{clientWidth:{value:600},clientHeight:{value:400}});
  const wall=createEmoteWall(root,{motion:'float',wallField:'magnetic',ttlMs:60000});
  try{
   wall.receive(packet('one'));wall.receive(packet('two'));
   const items=Array.from(root.querySelectorAll<HTMLElement>('[data-wall-item]'));
   items.forEach((el,i)=>Object.defineProperties(el,{offsetWidth:{value:30},offsetHeight:{value:30},offsetLeft:{value:100+i*100},offsetTop:{value:100}}));
   clock.step(16);clock.step(32);
   expect(items[0]!.dataset.motion).toBe('still');expect(items[0]!.style.translate).not.toBe('');expect(clock.pending()).toBe(1);
   wall.configure({wallField:'vortex'});clock.step(48);expect(clock.pending()).toBe(1);
   wall.configure({wallField:'none'});expect(items[0]!.dataset.motion).toBe('float');expect(items[0]!.style.translate).toBe('');expect(clock.pending()).toBe(0);
  }finally{wall.dispose();}
 });
});

it('keeps dense physical fields deterministic, finite and inside the reserved-region constraints',()=>{
 const obstacle={x:210,y:120,width:160,height:140};
 for(const mode of ['magnetic','repel','vortex','cohesion'] as const){
  const a=Array.from({length:60},(_,i)=>body(20+(i%12)*44,20+Math.floor(i/12)*65,0,0,25,22)),b=a.map(x=>({...x}));
  for(let i=0;i<90;i++){
   for(const bodies of [a,b])advanceWallCollisions(bodies,600,400,.05,obstacle,mode,4,undefined,{wallFieldRadius:600,wallFieldStrength:3});
   expect(a).toEqual(b);
   for(const x of a){
    expect(Number.isFinite(x.x+x.y+x.vx+x.vy)).toBe(true);
    expect(x.x>=0&&x.y>=0&&x.x+x.width<=600.001&&x.y+x.height<=400.001).toBe(true);
    expect(x.x<370&&x.x+x.width>210&&x.y<260&&x.y+x.height>120).toBe(false);
   }
  }
 }
});

describe('wall environment',()=>{
 const environment={wallWind:180,wallGravity:-240,wallRaidShockwave:true,wallShockwaveStrength:1};
 it('roundtrips opt-in environment settings and only exposes them on shared-plane physics',()=>{
  const o=normalizeOptions({motion:'collide',...environment});
  expect(readOptions(writeOptions(o,'wall'),'wall')).toMatchObject(environment);
  expect(isOptionApplicable('wallWind',o)).toBe(true);
  expect(isOptionApplicable('wallWind',normalizeOptions({motion:'custom'}))).toBe(false);
  expect(isOptionApplicable('wallWind',normalizeOptions({motion:'custom',wallField:'cohesion'}))).toBe(true);
  expect(DEFAULT_OPTIONS).toMatchObject({wallWind:0,wallGravity:0,wallRaidShockwave:false,wallShockwaveStrength:1});
 });
 it('adds signed acceleration to existing fields without changing neutral physics',()=>{
  const a=body(250,180,0,0),b={...a};
  advanceWallCollisions([a],600,400,.05,null,'cohesion',1,undefined,undefined,environment);
  advanceWallCollisions([b],600,400,.05,null,'cohesion');
  expect(a.vx).toBeGreaterThan(0);expect(a.vy).toBeLessThan(0);
  expect(b.vx).toBe(0);expect(b.vy).toBe(0);
 });
 it('pushes outward from the stage center with a bounded, single impulse',async()=>{
  const {applyWallShockwave}=await import('../src/wall-environment');
  const b=[body(100,186,0,0),body(472,186,0,0),body(286,186,0,0)];
  applyWallShockwave(b,600,400,1,1);
  expect(b[0]!.vx).toBeLessThan(-50);expect(b[1]!.vx).toBeGreaterThan(50);
  expect(b[2]!.vx).toBe(0);
  for(const a of b)expect(Math.hypot(a.vx,a.vy)).toBeLessThanOrEqual(400);
 });
 it('deduplicates live raids, ignores replay and requires explicit synthetic authorization',async()=>{
  const {createRaidShockwaveGate}=await import('../src/wall-environment');
  let now=10000;const gate=createRaidShockwaveGate(()=>now);
  const signal={schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'test',origin:'live'},event:{type:'raid',id:'r1',occurredAtMs:now,receivedAtMs:now}} as const;
  expect(gate.accept(signal)).toBe(true);expect(gate.accept(signal)).toBe(false);
  expect(gate.accept({...signal,event:{...signal.event,id:'r2'}})).toBe(false);
  now+=3000;
  expect(gate.accept({...signal,source:{...signal.source,origin:'replay'}})).toBe(false);
  const test={...signal,source:{...signal.source,origin:'test'},event:{...signal.event,id:'test'}} as const;
  expect(gate.accept(test)).toBe(false);expect(gate.accept(test,true)).toBe(true);
 });
 it('queues a shockwave only while eligible and clears it on disable',()=>{
  const clock=frameClock();const root=document.createElement('div');
  Object.defineProperties(root,{clientWidth:{value:600},clientHeight:{value:400}});
  const sim=createWallCollisions(root);const el=document.createElement('div');root.append(el);
  Object.defineProperties(el,{offsetWidth:{value:28},offsetHeight:{value:28},offsetLeft:{value:100},offsetTop:{value:186}});
  try{
   sim.track('a',el);expect(sim.shockwave(1)).toBe(false);
   sim.setEnabled(true);expect(sim.shockwave(1)).toBe(true);clock.step(16);
   expect(parseFloat(el.style.translate)).toBeLessThan(-1);
   sim.setMode('custom');expect(sim.shockwave(1)).toBe(false);
   sim.setEnabled(false);expect(el.style.translate).toBe('');expect(clock.pending()).toBe(0);
  }finally{sim.dispose();}
 });
});
