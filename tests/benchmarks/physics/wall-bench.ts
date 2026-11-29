import {advanceWallCollisions,type CollisionBody} from '../../../src/wall-collisions';
type Solver=(bodies:CollisionBody[],width:number,height:number,seconds:number)=>void;
type Kernel={memory:WebAssembly.Memory;body_ptr():number;capacity():number;advance(n:number,w:number,h:number,dt:number):number};
const width=1920,height=1080,dt=1/60;
function fixture(n:number,dense=false,seed=42):CollisionBody[]{
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 return Array.from({length:n},()=>{const w=24+random()*64,h=24+random()*64;return {x:random()*(dense?480:width-w),y:random()*(dense?270:height-h),vx:(random()-.5)*180,vy:(random()-.5)*180,width:w,height:h};});
}
const clone=(b:CollisionBody[])=>b.map(x=>({...x}));
function adapter(kernel:Kernel):Solver{
 const buffer=new Float64Array(kernel.memory.buffer,kernel.body_ptr(),kernel.capacity()*6);
 return (b,w,h,t)=>{
  if(b.length>kernel.capacity())throw Error('Kernel capacity exceeded');
  for(let i=0;i<b.length;i++){const a=b[i]!,j=i*6;buffer[j]=a.x;buffer[j+1]=a.y;buffer[j+2]=a.vx;buffer[j+3]=a.vy;buffer[j+4]=a.width;buffer[j+5]=a.height;}
  if(kernel.advance(b.length,w,h,t)!==1)throw Error('Kernel rejected frame');
  for(let i=0;i<b.length;i++){const a=b[i]!,j=i*6;a.x=buffer[j]!;a.y=buffer[j+1]!;a.vx=buffer[j+2]!;a.vy=buffer[j+3]!;}
 };
}
function verify(solver:Solver){
 let maxError=0,comparisons=0;
 const compare=(a:CollisionBody[],b:CollisionBody[])=>{
  for(let i=0;i<a.length;i++)for(const k of ['x','y','vx','vy','width','height'] as const){
   const x=a[i]![k],y=b[i]![k],error=Math.abs(x-y);
   if(!Number.isFinite(y)||error>1e-9)throw Error('Parity failure '+i+' '+k+' '+x+' vs '+y);
   maxError=Math.max(maxError,error);comparisons++;
  }
 };
 const edge:CollisionBody[]=[{x:0,y:0,vx:30,vy:50,width:50,height:15},{x:0,y:0,vx:-10,vy:-60,width:23,height:45},{x:0,y:0,vx:3,vy:7,width:55,height:55}];
 for(const {b,w,h} of [{b:edge,w:40,h:30},{b:fixture(40),w:width,h:height},{b:fixture(300,true),w:width,h:height},{b:fixture(300,false,123),w:width,h:height},{b:fixture(0),w:width,h:height}]){
  const a=clone(b),c=clone(b);
  for(let i=0;i<120;i++){const t=i%13===0?60:i%17===0?NaN:i%19===0?-1:dt;advanceWallCollisions(a,w,h,t);solver(c,w,h,t);compare(a,c);}
 }
 return {comparisons,maxError};
}
function stats(values:number[]){
 values.sort((a,b)=>a-b);return {p50:values[Math.floor(values.length*.5)]!,p95:values[Math.floor(values.length*.95)]!};
}
// Batched per-frame timings avoid timer quantization. Each batch starts
// with identical bodies; warmup and setup are outside the timing region.
function measure(solver:Solver|undefined,n:number,dense:boolean,dom:boolean){
 const base=fixture(n,dense),root=document.createElement('div');
 root.style.cssText='position:relative;width:1920px;height:1080px;overflow:hidden;';
 const elements=dom?base.map(a=>{const e=document.createElement('div');e.style.cssText='position:absolute;background:#eee;width:'+a.width+'px;height:'+a.height+'px;';root.append(e);return e;}):[];
 if(dom)document.body.append(root);
 const step=(solve:Solver,b:CollisionBody[])=>{solve(b,width,height,dt);if(dom){for(let i=0;i<n;i++){const a=b[i]!;elements[i]!.style.translate=a.x.toFixed(2)+'px '+a.y.toFixed(2)+'px';}void root.offsetWidth;}};
 const algorithms=solver?[advanceWallCollisions,solver]:[advanceWallCollisions];
 for(const solve of algorithms){const warm=clone(base);for(let i=0;i<180;i++)step(solve,warm);}
 const samples=algorithms.map(()=>[] as number[]),batch=dom?16:120;
 for(let s=0;s<32;s++){
  const order=s%2===0?algorithms.map((_,i)=>i):algorithms.map((_,i)=>i).reverse();
  for(const i of order){
   const solve=algorithms[i]!,b=clone(base);
   // Reset DOM to the same starting positions outside the measured region.
   if(dom){for(let j=0;j<n;j++){elements[j]!.style.translate=b[j]!.x.toFixed(2)+'px '+b[j]!.y.toFixed(2)+'px';}void root.offsetWidth;}
   const start=performance.now();for(let j=0;j<batch;j++)step(solve,b);
   samples[i]!.push((performance.now()-start)/batch);
  }
 }
 root.remove();return {js:stats(samples[0]!),rust:solver?stats(samples[1]!):undefined};
}
export async function run(wasm?:ArrayBuffer){
 const rows:unknown[]=[];
 let solver:Solver|undefined,parity:ReturnType<typeof verify>|undefined,initMs:number|undefined;
 if(wasm){const t=performance.now();const {instance}=await WebAssembly.instantiate(wasm);initMs=performance.now()-t;solver=adapter(instance.exports as unknown as Kernel);parity=verify(solver);}
 for(const [n,dense] of [[40,false],[150,false],[300,false],[300,true],[1000,false]] as const){
  for(const dom of (n===1000?[false]:[false,true])){
   rows.push({n,dense,dom,...measure(solver,n,dense,dom)});
  }
 }
 return {parity,initMs,wasmBytes:wasm?.byteLength,rows};
}
