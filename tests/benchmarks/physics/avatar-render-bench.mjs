// Real avatar renderer, deterministic offline messages and manually driven RAF.
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../../..');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const baseline=process.env.AVATAR_BASELINE;
const baselinePath=resolve(root,'src/avatar-scene-benchmark-baseline.ts');
const baselineSource=baseline?execFileSync('git',['show',baseline+':src/avatar-scene.ts'],{cwd:root,encoding:'utf8'}):null;
const server=await createServer({root,plugins:baselineSource?[{name:'avatar-benchmark-baseline',resolveId(id){if(id==='/src/avatar-scene-benchmark-baseline.ts')return baselinePath;},load(id){if(id===baselinePath)return baselineSource;}}]:[],cacheDir:'node_modules/.vite-avatar-bench',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:Number(process.env.BENCH_DPR??1)});await page.goto(server.resolvedUrls.local[0]+'avatars.html?live=0');
 const results=await page.evaluate(async baseline=>{
  const {createAvatarWorld}=await import('/src/avatar-world.ts'),{createAvatarScene}=await import('/src/avatar-scene.ts');
  const reference=baseline?(await import('/src/avatar-scene-benchmark-baseline.ts')).createAvatarScene:null;
  const originalRAF=window.requestAnimationFrame,originalCancel=window.cancelAnimationFrame;
  const rows=[];
  const stats=a=>{a.sort((a,b)=>a-b);return {p50:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)]};};
  const msg=i=>({id:'test'+i,timestamp:1,user:{name:'Viewer '+i,id:String(i),badges:[]},parts:[{type:'text',text:'hello'}]});
  try{
   if(reference){
    const capture=async factory=>{
     let next,id=0;
     window.requestAnimationFrame=fn=>{next=fn;return ++id;};window.cancelAnimationFrame=()=>{next=undefined;};
     const host=document.createElement('div');host.style.cssText='position:fixed;width:720px;height:320px';document.body.append(host);
     const scene=factory(host,{maxActive:24,activity:'playful',palette:{background:'#192d38',foreground:'#fff',accent:'#abc'}});
     const frames=[];
     try{
      for(let i=0;i<24;i++)scene.receive(msg(i));
      scene.receive({...msg(2),id:'emote',parts:[{type:'emote',emote:{id:'heart',code:'Viewer 2',url:'/heart.svg',overlays:[],modifiers:[]}}]});
      for(let i=0;i<120;i++){
       if(i===20)scene.receive({...msg(3),id:'rename',user:{...msg(3).user,name:'Changed name'}});
       if(i===40){host.style.width='240px';host.style.height='96px';scene.configure({size:100});await new Promise(done=>originalRAF.call(window,()=>originalRAF.call(window,done)));}
       if(i===60)scene.configure({palette:null});
       if(i===80)scene.configure({palette:{background:'#303030',foreground:'#fc0',accent:'#abc'}});
       if(i===100)scene.removeMessage('emote');
       const cb=next;next=undefined;cb(i*16.667);
       if([0,21,41,61,81,101,119].includes(i)){
        const canvas=host.querySelector('canvas');frames.push({width:canvas.width,height:canvas.height,pixels:canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data});
       }
      }
     }finally{scene.dispose();host.remove();}
     return frames;
    };
    const a=await capture(reference),b=await capture(createAvatarScene);
    let compared=0;
    for(let i=0;i<a.length;i++){
     if(a[i].width!==b[i].width||a[i].height!==b[i].height)throw Error('Canvas size parity failed');
     for(let j=0;j<a[i].pixels.length;j++){if(a[i].pixels[j]!==b[i].pixels[j])throw Error('Canvas pixel mismatch at frame '+i+' byte '+j);compared++;}
    }
    rows.push({mode:'pixel-parity',frames:a.length,compared,maximumDifference:0});
   }
   for(const n of [24,80]){
    const world=createAvatarWorld({maxActive:n,activity:'playful'});for(let i=0;i<n;i++)world.receive(msg(i));
    for(let i=0;i<180;i++)world.step(16.667);
    const samples=[];for(let i=0;i<30;i++){const t=performance.now();for(let j=0;j<100;j++)world.step(16.667);samples.push((performance.now()-t)/100);}
    rows.push({n,mode:'world',...stats(samples)});world.dispose();
    const cases=reference?Array.from({length:6},(_,i)=>({mode:'palette-names',variant:[1,2,5].includes(i)?'optimized':'baseline',factory:[1,2,5].includes(i)?createAvatarScene:reference})):['no-names','shadow-names','palette-names'].map(mode=>({mode,variant:'current',factory:createAvatarScene}));
    for(const {mode,variant,factory} of cases){
     let next,id=0;
     window.requestAnimationFrame=fn=>{next=fn;return ++id;};window.cancelAnimationFrame=()=>{next=undefined;};
     const host=document.createElement('div');host.style.cssText='position:fixed;width:1200px;height:600px;';document.body.append(host);
     let viewportReads=0;
     for(const key of ['clientWidth','clientHeight']){
      const getter=Object.getOwnPropertyDescriptor(Element.prototype,key).get;
      Object.defineProperty(host,key,{get(){viewportReads++;return getter.call(this);}});
     }
     const scene=factory(host,{maxActive:n,activity:'playful',showNames:mode!=='no-names',palette:mode==='palette-names'?{background:'#192d38',foreground:'#fff',accent:'#abc'}:null});
     for(let i=0;i<n;i++)scene.receive(msg(i));
     const ctx=host.querySelector('canvas').getContext('2d');let measures=0,texts=0,rects=0,images=0;
     for(const [key,count] of [['measureText',()=>measures++],['fillText',()=>texts++],['fillRect',()=>rects++],['drawImage',()=>images++]]){
      const orig=ctx[key].bind(ctx);ctx[key]=(...args)=>{count();return orig(...args);};
     }
     let time=0;const step=()=>{const cb=next;if(!cb)throw Error('Missing RAF');next=undefined;cb(time+=16.667);};
     for(let i=0;i<180;i++)step();
     measures=texts=rects=images=viewportReads=0;const times=[];
     for(let i=0;i<30;i++){const t=performance.now();for(let j=0;j<12;j++)step();times.push((performance.now()-t)/12);}
     rows.push({n,mode,variant,...stats(times),measures,texts,rects,images,viewportReads});
     scene.dispose();host.remove();
    }
   }
  }finally{window.requestAnimationFrame=originalRAF;window.cancelAnimationFrame=originalCancel;}
  return rows;
 },!!baseline);
 console.log(JSON.stringify({browser:browser.version(),results},null,2));
}finally{await browser?.close();await server.close();}
