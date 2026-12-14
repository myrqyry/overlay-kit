import {afterEach,expect,it,vi} from 'vitest';
import {createAvatarScene} from '../src/avatar-scene';
import {getAvatarMascot,listAvatarMascots,registerAvatarMascot,type AvatarMascotFrame} from '../src/avatar-mascots';
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
const pack=(id:string)=>({id,name:'Local '+id,description:'A local creature',create:()=>({draw:vi.fn(),dispose:vi.fn()})});
it('registers only explicit local adapters with stable IDs, rejects reserved and duplicate IDs',()=>{
 const p=pack('test-mascot'),release=registerAvatarMascot(p);
 try{
  expect(listAvatarMascots().map(x=>x.id)).toContain(p.id);
  expect(getAvatarMascot(p.id)?.create).toBe(p.create);
  expect(Object.isFrozen(getAvatarMascot(p.id))).toBe(true);
  expect(()=>registerAvatarMascot(p)).toThrow();
  expect(()=>registerAvatarMascot(pack('https://example.org/mascot.js'))).toThrow();
  expect(()=>registerAvatarMascot(pack('builtin'))).toThrow();
  expect(()=>registerAvatarMascot({...pack('bad'),create:null as never})).toThrow();
 }finally{release();release();}
 expect(getAvatarMascot(p.id)).toBeUndefined();
});
function setup(){
 let id=0;const pending=new Map<number,FrameRequestCallback>();
 vi.stubGlobal('requestAnimationFrame',(fn:FrameRequestCallback)=>{pending.set(++id,fn);return id;});
 vi.stubGlobal('cancelAnimationFrame',(id:number)=>pending.delete(id));
 const context=()=>new Proxy({drawImage:vi.fn(),fillRect:vi.fn(),reset:vi.fn(),measureText:()=>({width:20})},{get:(t,k)=>Reflect.get(t,k)??(()=>{})});
 const contexts:ReturnType<typeof context>[]=[];
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(()=>{const ctx=context();contexts.push(ctx);return ctx as unknown as CanvasRenderingContext2D;});
 const root=()=>{const e=document.createElement('div');Object.defineProperties(e,{clientWidth:{value:600},clientHeight:{value:250}});return e;};
 const step=()=>{const callbacks=[...pending.values()];pending.clear();callbacks.forEach(fn=>fn(16));};
 const message={id:'one',timestamp:1,user:{name:'Fox',badges:[],color:'#123456'},parts:[{type:'text' as const,text:'hello'}]};
 return {root,contexts,pending,step,message};
}
it('mounts an adapter per scene, uses an isolated reusable raster, preserves actor identity and disposes on switch',()=>{
 const {root,contexts,pending,step,message}=setup();
 const draw=vi.fn((_ctx:CanvasRenderingContext2D,_frame:AvatarMascotFrame)=>{}),dispose=vi.fn(),create=vi.fn(()=>({draw,dispose}));
 const release=registerAvatarMascot({...pack('test-draw'),create});
 const a=createAvatarScene(root(),{mascot:'test-draw',viewerColors:true}),b=createAvatarScene(root());
 try{
  expect(create).toHaveBeenCalledTimes(1);expect(pending.size).toBe(0);
  a.receive(message);b.receive(message);const before=a.snapshot()[0];step();
  expect(draw).toHaveBeenCalledTimes(1);
  expect(draw.mock.calls[0]?.[1]).toMatchObject({color:'#123456',species:'bunny'});
  expect(contexts[0]?.drawImage).toHaveBeenCalledTimes(1);
  expect(contexts[2]?.drawImage).not.toHaveBeenCalled();
  step();expect(contexts).toHaveLength(3);
  a.configure({mascot:'builtin'});expect(dispose).toHaveBeenCalledTimes(1);
  expect(a.snapshot()[0]).toEqual(before);step();expect(draw).toHaveBeenCalledTimes(2);
 }finally{a.dispose();b.dispose();release();}
 expect(dispose).toHaveBeenCalledTimes(1);expect(pending.size).toBe(0);
});
it('falls back on unknown ID or throwing adapter, retires once and keeps the scene running',()=>{
 const {root,contexts,pending,step,message}=setup();
 const draw=vi.fn(()=>{throw Error('bad local draw');}),dispose=vi.fn();
 const release=registerAvatarMascot({...pack('broken-draw'),create:()=>({draw,dispose})});
 const element=root(),scene=createAvatarScene(element,{mascot:'broken-draw'});
 try{
  scene.receive(message);step();step();
  expect(draw).toHaveBeenCalledTimes(1);expect(dispose).toHaveBeenCalledTimes(1);
  expect(contexts[0]?.fillRect).toHaveBeenCalled();expect(contexts[0]?.drawImage).not.toHaveBeenCalled();
  expect(element.querySelector('canvas')?.dataset.avatarMascot).toBe('builtin');expect(pending.size).toBe(1);
  scene.configure({mascot:'https://example.org/a.js'});step();expect(draw).toHaveBeenCalledTimes(1);
 }finally{scene.dispose();release();}
 expect(dispose).toHaveBeenCalledTimes(1);
});

it('ships three additional selectable local mascots and keeps all pose artwork within the sprite grid',()=>{
 for(const id of ['sprout','crt-buddy','lantern-spirit']){
  const mascot=getAvatarMascot(id);expect(mascot,id).toBeDefined();
  const renderer=mascot!.create();const fillRect=vi.fn();const ctx={fillRect,fillStyle:''} as unknown as CanvasRenderingContext2D;
  for(const activity of ['walk','rest','dance','wave'] as const)for(const stride of [-3,0,3])for(const timeMs of [0,100,400,900]){
   fillRect.mockClear();renderer.draw(ctx,{species:'bunny',color:'#123456',pose:{stride,closedEyes:activity==='rest',gaze:1,hand:2},activity:activity as AvatarMascotFrame['activity'],timeMs});
   expect(fillRect.mock.calls.length,id).toBeGreaterThan(0);
   for(const [x,y,w,h] of fillRect.mock.calls){expect(x,id).toBeGreaterThanOrEqual(-28);expect(x+w,id).toBeLessThanOrEqual(28);expect(y,id).toBeGreaterThanOrEqual(-44);expect(y+h,id).toBeLessThanOrEqual(0);}
  }
 }
});
