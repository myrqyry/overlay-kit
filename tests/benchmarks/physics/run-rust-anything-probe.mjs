// Optional migration-tool qualification. No production bindings or changes.
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync,copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const exe=process.env.RUST_ANYTHING_BIN??'rust-anything';
const here=import.meta.dirname,root=resolve(here,'../../..');
const base=mkdtempSync(resolve(process.env.BENCH_TMPDIR??tmpdir(),'wall-ra-'));
const run=(args)=>execFileSync(exe,args,{cwd:base,encoding:'utf8',maxBuffer:16*1024*1024});
const write=(p,s)=>writeFileSync(resolve(base,p),s);
try{
 console.log(run(['--version']).trim());
 mkdirSync(resolve(base,'probe/src'),{recursive:true});
 write('probe/package.json','{"name":"wall-qualification","private":true,"type":"module"}');
 const source=readFileSync(resolve(root,'src/wall-collisions.ts'),'utf8');
 const start=source.indexOf('export interface CollisionBody'),end=source.indexOf('type Tracked =',start);
 assert.ok(start>=0&&end>start,'review numeric solver boundary');
 const numeric=source.slice(start,end);
 write('probe/src/wall-collisions.ts',numeric);
 const raw=resolve(base,'raw-port'),wrapped=resolve(base,'wrapped-port'),probe=resolve(base,'probe');
 const bridge=(out)=>run(['bridge',probe,'src/wall-collisions.ts','--kind','wasm','--end-state','bindings','--out',out]);
 const body=(x,y,vx,vy,width=8,height=8)=>({x,y,vx,vy,width,height});
 const rawCases=[[ [body(3,2,100,20)],100,100,.03],[[body(0,0,30,0),body(3,0,-30,0)],100,100,.01]];
 const cases=(name,rows)=>rows.map(args=>JSON.stringify({fn:name,args})).join('\n')+'\n';
 write('raw.jsonl',cases('advanceWallCollisions',rawCases));
 console.log(bridge(raw).trim());
 console.log(run(['record',raw,'--count','0','--inputs',resolve(base,'raw.jsonl')]).trim());
 write('noop.cjs','exports.advanceWallCollisions=()=>{};');
 const diff=(crate,module)=>{const result=spawnSync(exe,['diff',crate,'--module',resolve(base,module),'--json'],{cwd:base,encoding:'utf8',maxBuffer:16*1024*1024});if(!result.stdout)throw Error(result.stderr||'No diff report');return JSON.parse(result.stdout);};
 const rawReport=diff(raw,'noop.cjs');
 console.log('Raw mutation-blind negative control:',JSON.stringify({total:rawReport.total,passed:rawReport.passed,failed:rawReport.failed}));
 assert.equal(rawReport.total,2);
 // Explicitly expose all mutated output. Do not modify the production solver.
 write('probe/src/wall-collisions.ts',numeric.replace('export function advanceWallCollisions','function advanceWallCollisions')+
 '\nexport function simulateWall(bodies:CollisionBody[],width:number,height:number,seconds:number):CollisionBody[]{advanceWallCollisions(bodies,width,height,seconds);return bodies;}\n');
 console.log(bridge(wrapped).trim());
 let seed=42;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const rows=[...rawCases,[[],100,100,.016],[ [body(0,0,3,4,50,60)],10,12,.05],[[body(20,20,0,30),body(20,23,0,-30)],100,100,.01]];
 for(const n of [1,2,8,40,150,300,1000]){
  for(let i=0;i<12;i++){
   const w=i%3===0?100:1920,h=i%3===0?80:1080;
   const bodies=Array.from({length:n},()=>body(rand()*w,rand()*h,(rand()-.5)*180,(rand()-.5)*180,24+rand()*64,24+rand()*64));
   rows.push([bodies,w,h,[-1,0,1/60,0.05,1][i%5]]);
  }
 }
 write('wrapped.jsonl',cases('simulateWall',rows));
 console.log(run(['record',wrapped,'--count','0','--inputs',resolve(base,'wrapped.jsonl')]).trim());
 write('identity.cjs','exports.simulateWall=(bodies)=>bodies;');
 const bad=diff(wrapped,'identity.cjs');
 assert.equal(bad.total,rows.length);assert.ok(bad.failed>0,'negative control must fail');
 console.log('Explicit-output negative control:',JSON.stringify({total:bad.total,passed:bad.passed,failed:bad.failed}));
 const wasm=resolve(base,'wall.wasm');
 execFileSync('rustc',['--edition=2021','--target=wasm32-unknown-unknown','--crate-type=cdylib','-C','opt-level=3','-C','lto=fat','-C','panic=abort','-C','strip=symbols',resolve(here,'wall.rs'),'-o',wasm],{stdio:'inherit'});
 write('wasm.cjs',`const fs=require('node:fs');
 const {exports:k}=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(__dirname+'/wall.wasm')));
 const buffer=new Float64Array(k.memory.buffer,k.body_ptr(),k.capacity()*6);
 const keys=['x','y','vx','vy','width','height'];
 exports.simulateWall=(bodies,w,h,t)=>{
  if(bodies.length>k.capacity())throw Error('capacity exceeded');
  bodies.forEach((b,i)=>keys.forEach((key,j)=>buffer[i*6+j]=b[key]));
  if(k.advance(bodies.length,w,h,t)!==1)throw Error('kernel rejected frame');
  return bodies.map((b,i)=>Object.fromEntries(keys.map((key,j)=>[key,buffer[i*6+j]])));
 };`);
 const good=diff(wrapped,'wasm.cjs');
 console.log('Compiled Rust/WASM diff:',JSON.stringify({total:good.total,passed:good.passed,failed:good.failed}));
 if(good.failed)console.log('First mismatch:',JSON.stringify(good.mismatches[0]).slice(0,600));
 assert.equal(good.total,rows.length);assert.equal(good.failed,0);assert.equal(good.passed,rows.length);
 // This is the tool's recorded diff through a custom module, not its
 // generated crate build/gate or an enabled migration.
 console.log('PASS: explicit mutation output detects wrong behavior and matches real WASM');
 if(process.argv.includes('--full-gate')){
  // Use the verified dependency resolution and a separate scratch target.
  // No generated files are imported by the application.
  copyFileSync(resolve(here,'wall-generated.Cargo.lock'),resolve(wrapped,'Cargo.lock'));
  const env={...process.env,CARGO_TARGET_DIR:process.env.CARGO_TARGET_DIR??resolve(base,'target')};
  const gate=()=>{
   const result=spawnSync(exe,['gate',wrapped,'--json'],{cwd:base,env,encoding:'utf8',maxBuffer:16*1024*1024});
   if(!result.stdout)throw Error(result.stderr||'No gate report');
   return {status:result.status,report:JSON.parse(result.stdout)};
  };
  const stub=gate();
  assert.equal(stub.report.passed,false,'unfinished generated port must fail');
  assert.ok(stub.report.checks.some(c=>c.name==='ported'&&!c.passed));
  assert.ok(stub.report.checks.some(c=>c.name==='behavior'&&!c.passed));
  console.log('Full gate rejected stub:',JSON.stringify(stub.report.checks.filter(c=>!c.passed)));
  copyFileSync(resolve(here,'wall-generated-port.rs'),resolve(wrapped,'src/port.rs'));
  const complete=gate();
  console.log('Full generated bridge gate:',JSON.stringify(complete.report,null,2));
  assert.equal(complete.status,0);
  assert.equal(complete.report.passed,true);
  assert.ok(complete.report.checks.every(c=>c.passed));
  const behavior=complete.report.checks.find(c=>c.name==='behavior');
  assert.ok(behavior?.detail.includes(rows.length+'/'+rows.length));
 }

}finally{if(process.env.KEEP_PROBE==='1')console.log('Probe retained:',base);else rmSync(base,{recursive:true,force:true});}
