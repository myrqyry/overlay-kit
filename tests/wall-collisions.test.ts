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
  for(const wallMotionMaterial of ['rigid','rubber'] as const)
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
