// Experimental evidence only; never included in browser-source runtime.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../../..');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-shader-probe',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 const args=['--no-sandbox'];
 if(process.env.FX_GPU==='1')args.push('--enable-gpu','--use-gl=angle','--use-angle=gl');
 else args.push('--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader');
 browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',args});
 const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]+'wall.html?live=0');
 const report=await page.evaluate(async()=>{
  const {createEmoteWall}=await import('/src/views.ts');
  const root=document.querySelector('#overlay-root');
  root.replaceChildren();
  const wall=createEmoteWall(root,{motion:'still',size:64,maxActive:100,ttlMs:120000,entrance:'none',exit:'none'});
  const sample=(i)=>({id:'fx-'+i,sourceId:'twitch:fixture',timestamp:Date.now(),user:{name:'Viewer',username:'viewer',badges:[]},parts:[{type:'emote',emote:{id:'smile',code:'smile',url:'/assets/smile.svg',overlays:[],modifiers:[]}}]});
  for(let i=0;i<40;i++)wall.receive(sample(i));
  await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
  const items=[...root.querySelectorAll('.overlay-wall-item')];
  if(items.length!==40)throw Error('Expected 40 real wall items, got '+items.length);
  const canvas=document.createElement('canvas');
  canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
  root.prepend(canvas);
  const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});
  if(!gl){canvas.remove();wall.dispose();return {available:false};}
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  // Original analytic event rings; no code copied from OBS effects.
  const vertex='#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.0-1.0,0.,1.);}';
  const fragment=`#version 300 es
precision highp float;
uniform vec2 resolution;
uniform vec4 pulses[8];
out vec4 color;
void main(){
 vec2 p=gl_FragCoord.xy/resolution.y;
 float a=0.;vec3 rgb=vec3(0.);
 for(int i=0;i<8;i++){
  vec4 e=pulses[i];
  if(e.w<=0. || e.z<0. || e.z>=1.)continue;
  float r=length(p-e.xy);
  float ring=1.-smoothstep(.002,.022,abs(r-(.06+.36*e.z)));
  float opacity=ring*(1.-e.z)*e.w;
  vec3 tint=mix(vec3(.28,.82,1.),vec3(1.,.42,.75),e.z);
  rgb+=tint*opacity;a+=opacity;
 }
 color=vec4(a>0.?rgb/max(a,.00001):vec3(0.),clamp(a,0.,1.));
}`;
  const shaders=[];
  const compile=(type,code)=>{
   const s=gl.createShader(type);shaders.push(s);gl.shaderSource(s,code);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;
  };
  const prog=gl.createProgram();gl.attachShader(prog,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const res=gl.getUniformLocation(prog,'resolution'),pulses=gl.getUniformLocation(prog,'pulses[0]');
  const values=new Float32Array(32);
  const pixel=new Uint8Array(4);
  const resize=(w,h)=>{canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);gl.uniform2f(res,w,h);};
  const draw=()=>{gl.uniform4fv(pulses,values);gl.drawArrays(gl.TRIANGLES,0,3);};
  const at=(x,y)=>{gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);return [...pixel];};
  resize(640,360);
  draw();const empty=at(320,180);
  values.set([320/360,180/360,0,1]);
  draw();const ring=at(342,180),outside=at(0,0),center=at(320,180);
  values[2]=.75;draw();const moved=at(342,180);
  values[2]=1;draw();const expired=at(342,180);
  // Synchronized single draw/readback measurements are NOT GPU frame time.
  // A tiny readback forces completion and includes transfer/queue overhead.
  const samples=[];
  for(const [w,h] of [[640,360],[1280,720],[1920,1080]]){
   resize(w,h);
   for(let i=0;i<8;i++)values.set([(i+.5)/8*w/h,.5,.3,0.8],i*4);
   const times=[];
   for(let i=0;i<24;i++){
    values[2]=i/32;
    const t=performance.now();draw();at(Math.floor(w/2),Math.floor(h/2));
    if(i>=4)times.push(performance.now()-t);
   }
   times.sort((a,b)=>a-b);samples.push({width:w,height:h,p50ms:times[10],p95ms:times[18]});
  }
  // Live DOM identities survive a shader pass; no readback from the DOM.
  const preserved=items.every(e=>e.isConnected)&&root.querySelectorAll('.overlay-wall-item').length===40;
  const error=gl.getError();
  gl.deleteProgram(prog);for(const s of shaders)gl.deleteShader(s);
  gl.getExtension('WEBGL_lose_context')?.loseContext();canvas.remove();
  const clean=canvas.isConnected===false;wall.dispose();
  return {available:true,renderer,empty,ring,outside,center,moved,expired,samples,preserved,clean,error};
 });
 console.log(JSON.stringify(report,null,2));
 assert.deepEqual(errors,[]);
 if(!report.available)process.exitCode=2;
 else{
  assert.deepEqual(report.empty,[0,0,0,0]);assert.ok(report.ring[3]>200);
  for(const k of ['outside','center','moved','expired'])assert.equal(report[k][3],0,k);
  assert.ok(report.preserved&&report.clean);assert.equal(report.error,0);
  console.log('PASS: compiled WebGL2 effect, alpha, event movement/expiry, preserved 40 real wall DOM items and resource cleanup');
 }
}finally{await browser?.close();await server.close();}
