// Real Chromium audio nodes and a generated local WAV. No external media.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-event-chime-release',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  const Native=window.AudioContext;
  window.probe={voices:[],ramps:[],stops:[],ended:0,closed:0,decodes:0};
  window.AudioContext=class extends Native{
   createGain(){
    const node=super.createGain(),param=node.gain,ramp=param.exponentialRampToValueAtTime.bind(param);
    param.exponentialRampToValueAtTime=(level,end)=>{window.probe.ramps.push({level,remaining:end-this.currentTime});return ramp(level,end);};
    return node;
   }
   createBufferSource(){
    const node=super.createBufferSource(),start=node.start.bind(node),stop=node.stop.bind(node);
    node.start=(...args)=>{
     const b=node.buffer,pcm=b.getChannelData(0);let peak=0,changes=0;
     for(let i=0;i<pcm.length;i++){peak=Math.max(peak,Math.abs(pcm[i]));if(i&&pcm[i-1]<0&&pcm[i]>=0)changes++;}
     window.probe.voices.push({duration:b.duration,peak,first:pcm[0],last:pcm.at(-1),changes});
     return start(...args);
    };
    node.stop=(end)=>{window.probe.stops.push(end===undefined?null:end-this.currentTime);return stop(end);};
    node.addEventListener('ended',()=>window.probe.ended++);
    return node;
   }
   decodeAudioData(...args){window.probe.decodes++;return super.decodeAudioData(...args);}
   close(){window.probe.closed++;return super.close();}
  };
  localStorage.setItem('myrqyry-overlay-kit-preview-enabled-v1',JSON.stringify({wall:false,chat:false,avatars:false,events:true}));
 });
 await page.goto(server.resolvedUrls.local[0]+'?eventSound=marimba');
 await page.locator('#edit-events').click();await page.locator('#events-preview[data-preview-ready=true]').waitFor();
 await page.locator('#search-options').fill('Alert chime');
 const select=page.locator('#opt-eventSound');
 for(const sound of ['marimba','glass-chord','lo-fi','fanfare','sparkle']){
  await select.selectOption(sound);await page.locator('#event-audition').click();
  await page.locator('#event-audition-status').getByText('Chime played',{exact:true}).waitFor();
 }
 assert.equal(new URL(await page.locator('#events-url').evaluate(e=>e.href)).searchParams.get('eventSound'),'sparkle');
 await page.locator('#event-audition-kind').selectOption('subscription');
 const tier=page.locator('[aria-label="Audition tier"]');
 await tier.fill('1000');await page.locator('#event-audition').click();
 await tier.fill('3000');await page.locator('#event-audition').click();
 const result=await page.evaluate(()=>window.probe);
 assert.equal(result.voices.length,7);assert.ok(result.voices.every(v=>v.peak>.05&&v.peak<=.800001&&v.first===0&&v.last===0));
 assert.ok(result.voices[6].changes>result.voices[5].changes);
 assert.ok(result.ramps.some(r=>r.level===.0001&&Math.abs(r.remaining-.015)<.005));
 const frame=page.frameLocator('#events-preview');assert.equal(await frame.locator('body').evaluate(()=>window.probe.voices.length),0);
 await page.evaluate(async()=>{
  const {createEventChimes}=await import('/src/index.ts');
  const audio=createEventChimes();window.custom=audio;
  const button=document.createElement('button');button.id='local-audio-unlock';button.textContent='Unlock local test';document.body.append(button);
  button.onclick=async()=>{button.dataset.ready=String(await audio.unlock());};
  const wav=seconds=>{
   const n=Math.floor(24000*seconds),bytes=new ArrayBuffer(44+n*2),v=new DataView(bytes);
   const ascii=(offset,s)=>{for(let i=0;i<s.length;i++)v.setUint8(offset+i,s.charCodeAt(i));};
   ascii(0,'RIFF');v.setUint32(4,36+n*2,true);ascii(8,'WAVE');ascii(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
   v.setUint32(24,24000,true);v.setUint32(28,48000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);ascii(36,'data');v.setUint32(40,n*2,true);
   // Deliberately nonzero endpoints and a full-level waveform.
   for(let i=0;i<n;i++)v.setInt16(44+2*i,Math.round(32767*Math.cos(2*Math.PI*440*i/24000)),true);
   return new Blob([bytes],{type:'audio/wav'});
  };
  window.wav=wav;
 });
 await page.locator('#local-audio-unlock').click();await page.locator('#local-audio-unlock[data-ready=true]').waitFor();
 const custom=await page.evaluate(async()=>{
  const a=window.custom;
  const invalid=await a.setLocalClip(new Blob(['x'],{type:'text/html'}));
  const long=await a.setLocalClip(window.wav(6));
  const accepted=await a.setLocalClip(window.wav(.5));
  const played=a.playLocal(50);
  return {invalid,long,accepted,played};
 });
 assert.deepEqual(custom,{invalid:false,long:false,accepted:true,played:'played'});
 const clip=await page.evaluate(()=>window.probe.voices.at(-1));
 assert.equal(clip.first,0);assert.equal(clip.last,0);assert.ok(clip.peak>.7&&clip.peak<=.800001);assert.ok(Math.abs(clip.duration-.5)<.01);
 await page.evaluate(()=>window.custom.stop());await page.waitForTimeout(100);
 await page.evaluate(async()=>{await window.custom.setLocalClip(null);window.custom.dispose();});
 assert.equal(await page.evaluate(()=>window.custom.playLocal(50)),'unavailable');
 assert.equal(await page.evaluate(()=>window.probe.closed),1);
 assert.deepEqual(errors,[]);
 console.log({newCues:5,tierPitchVerified:true,releaseSeconds:result.ramps[0]?.remaining,previewSilent:true,actualLocalWav:clip,oversizeDurationRejected:true,localClipDisposed:true});
}finally{await browser?.close();await server.close();}
