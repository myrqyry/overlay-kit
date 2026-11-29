// Test-only original ping-pong feedback, using a real bundled emote texture.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../../..');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-recursive-emote',server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 const args=['--no-sandbox','--use-gl=angle'];
 if(process.env.FX_GPU==='1')args.push('--enable-gpu','--use-angle=gl');
 else args.push('--use-angle=swiftshader','--enable-unsafe-swiftshader');
 browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',args});
 const page=await browser.newPage({viewport:{width:640,height:360}});
 await page.goto(server.resolvedUrls.local[0]+'notice.txt');
 const result=await page.evaluate(async()=>{
  const canvas=document.createElement('canvas'),w=640,h=360;
  canvas.width=w;canvas.height=h;document.body.replaceChildren(canvas);
  const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false});
  if(!gl)throw Error('WebGL2 unavailable');
  const info=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  const vertex='#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}';
  const fragment=`#version 300 es
precision highp float;
uniform sampler2D history, art;
uniform vec2 resolution,head;
uniform float angle,twist,zoom,decay,inject;
out vec4 color;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void main(){
 vec2 p=gl_FragCoord.xy;
 vec2 old=(rot(twist)*(p-resolution*.5))/zoom+resolution*.5;
 vec2 huv=old/resolution;
 vec4 prev=vec4(0.);
 if(all(greaterThanEqual(huv,vec2(0.)))&&all(lessThanEqual(huv,vec2(1.))))
  prev=floor(texture(history,huv)*decay*255.)/255.;
 vec2 uv=rot(-angle)*(p-head)/40.+.5;
 vec4 src=vec4(0.);
 if(inject>0.&&all(greaterThanEqual(uv,vec2(0.)))&&all(lessThanEqual(uv,vec2(1.)))){
  src=texture(art,uv);src.rgb*=src.a;
 }
 color=src+prev*(1.-src.a);
}`;
  const shaders=[];
  const compile=(type,code)=>{const s=gl.createShader(type);shaders.push(s);gl.shaderSource(s,code);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
  const program=gl.createProgram();
  gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const tex=()=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t;};
  const images=await Promise.all(['smile','heart','hat'].map(async name=>{
   const img=new Image();img.src='/assets/'+name+'.svg';await img.decode();
   const t=tex();gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);return t;
  }));
  const buffers=Array.from({length:2},()=>{const t=tex();gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('incomplete FBO');gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);return {t,f};});
  let index=0;
  gl.useProgram(program);const u=Object.fromEntries(['history','art','resolution','head','angle','twist','zoom','decay','inject'].map(k=>[k,gl.getUniformLocation(program,k)]));
  gl.uniform1i(u.history,0);gl.uniform1i(u.art,1);gl.uniform2f(u.resolution,w,h);gl.viewport(0,0,w,h);
  const step=({x=0,y=0,angle=0,twist=0,zoom=1,decay=.95,inject=1,art=0}={})=>{
   const next=1-index;gl.bindFramebuffer(gl.FRAMEBUFFER,buffers[next].f);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,buffers[index].t);
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,images[art]);
   gl.uniform2f(u.head,x,y);gl.uniform1f(u.angle,angle);gl.uniform1f(u.twist,twist);gl.uniform1f(u.zoom,zoom);gl.uniform1f(u.decay,decay);gl.uniform1f(u.inject,inject);
   gl.drawArrays(gl.TRIANGLES,0,3);index=next;
  };
  const pixels=new Uint8Array(w*h*4);
  const read=()=>{gl.bindFramebuffer(gl.FRAMEBUFFER,buffers[index].f);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);};
  const alpha=(x,y)=>pixels[(y*w+x)*4+3];
  const maxRegion=(x,y)=>{let a=0;for(let j=y-5;j<=y+5;j++)for(let i=x-5;i<=x+5;i++)a=Math.max(a,alpha(i,j));return a;};
  step({inject:0});read();const empty=pixels.every(v=>v===0);
  step({x:120,y:180});read();const fresh=maxRegion(120,180);
  step({x:220,y:180});read();const firstEcho=maxRegion(120,180),newHead=maxRegion(220,180),outside=alpha(5,5);
  // Move old history 90 degrees around center without inserting any new art.
  step({twist:Math.PI/2,inject:0});read();
  const rotated=maxRegion(320,280),old=maxRegion(220,180);
  for(let i=0;i<180;i++)step({inject:0});
  read();const expired=pixels.every(v=>v===0);
  // Render a winding trajectory with real textured history, not line geometry.
  const times=[];
  for(let i=0;i<100;i++){
   const a=i*.105;
   const t=performance.now();
   step({x:320+Math.cos(a)*180,y:180+Math.sin(a*1.3)*110,angle:a*2.2,twist:.009,zoom:1.003,decay:.977,art:Math.floor(i/34)});
   // For evidence only, not the intended render hot path.
   const p=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);
   if(i>=10)times.push(performance.now()-t);
  }
  read();let occupied=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>15)occupied++;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,buffers[index].f);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
  gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
  const error=gl.getError();times.sort((a,b)=>a-b);
  // Save before cleanup only when explicitly requested by the harness.
  const report={renderer,empty,fresh,firstEcho,newHead,outside,rotated,old,expired,occupied,p50ms:times[Math.floor(times.length*.5)],p95ms:times[Math.floor(times.length*.95)],error};
  window.releaseProbe=()=>{for(const b of buffers){gl.deleteFramebuffer(b.f);gl.deleteTexture(b.t);}for(const t of images)gl.deleteTexture(t);for(const s of shaders)gl.deleteShader(s);gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext();canvas.remove();return !canvas.isConnected;};
  return report;
 });
 console.log(JSON.stringify(result,null,2));
 assert.ok(result.empty&&result.expired);
 assert.ok(result.fresh>200&&result.newHead>200&&result.firstEcho>0&&result.firstEcho<result.fresh);
 assert.equal(result.outside,0);assert.ok(result.rotated>0);assert.equal(result.old,0);
 assert.ok(result.occupied>5000);assert.equal(result.error,0);
 if(process.env.FX_SCREENSHOT)await page.screenshot({path:process.env.FX_SCREENSHOT,omitBackground:true});
 assert.ok(await page.evaluate(()=>window.releaseProbe()));
 console.log('PASS: real emote texture injection, recursive history, rotation, decay to transparent, no GL errors and cleanup');
}finally{await browser?.close();await server.close();}
