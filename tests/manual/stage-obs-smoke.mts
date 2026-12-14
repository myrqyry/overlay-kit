// Native Linux OBS / CEF qualification with an isolated temporary profile,
// actual built stage and local relay, controlled upstream, no live broadcast.
import assert from 'node:assert/strict';
import {createServer,type ServerResponse} from 'node:http';
import {spawn,type ChildProcess} from 'node:child_process';
import {randomUUID,randomBytes} from 'node:crypto';
import {cpSync,openSync,closeSync,mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createLiveServer} from '../../server/http';
import {parseTwitchIrcLine,normalizeTwitchIrcFrame,type ChatEvent} from '@myrqyry/chatbus';
import {createStageSnapshot,stageSnapshotURL} from '../../src/stage-source';
import {restoreStageLayout,updateStageRegion} from '../../src/stage-layout';
import {stageLiveURL} from '../../src/stage-live-layout';
import {createPortableStage,renderPortableStage} from '../../src/portable-stage';
import {DEFAULT_OPTIONS} from '../../src/options';
import {build as bundleFixture} from 'esbuild';
const mascotProbe=process.argv.includes('--mascots');
const portableFast=process.argv.includes('--portable-fast');
const portable=portableFast||process.argv.includes('--portable'),stress=process.argv.includes('--stress'),audio=process.argv.includes('--audio');
assert.ok(!audio||!portable&&!stress,'Audio qualification is a separate managed-stage mode');
assert.ok(!mascotProbe||!audio&&!stress&&!portable,'Mascot qualification uses the hosted stage');
const stressViews=(process.env.OBS_STRESS_VIEWS??'wall,chat,avatars,events').split(',');
const stressStyle=process.env.OBS_STRESS_STYLE??'baseline';
const topology=process.env.OBS_STRESS_TOPOLOGY??'hosted';
assert.ok(['hosted','flat','frames','managed'].includes(topology));
assert.ok(topology==='hosted'||stress&&(topology==='managed'||stressViews.join(',')==='wall,chat'&&stressStyle==='baseline'),'Topology fixture requires baseline wall,chat stress');
const styles=['baseline','no-typewriter','no-collision','plain-chat','no-typewriter-no-collision'] as const;
assert.ok(styles.some(s=>s===stressStyle),'Unknown stress style variant');

const hardware=process.env.OBS_STRESS_HARDWARE==='1';
const desktop=hardware||process.env.OBS_STRESS_DESKTOP==='1';
const allViews=['wall','chat','avatars','events'] as const;
assert.ok(!stress||stressViews.length>0&&new Set(stressViews).size===stressViews.length&&stressViews.every(v=>allViews.some(a=>a===v)),'Select unique known layer names');
assert.ok(!desktop||stress,'Desktop display is stress-only');
const stressSeconds=Number(process.env.OBS_STRESS_SECONDS??20),stressRate=Number(process.env.OBS_STRESS_RATE??25);
assert.ok(!stress||!portable,'Stress uses the hosted stage');
assert.ok(!stress||(Number.isInteger(stressSeconds)&&stressSeconds>=5&&stressSeconds<=120&&Number.isInteger(stressRate)&&stressRate>=1&&stressRate<=100));
type StressState={ready:boolean;graphics:string;seen:number;wallSeen:number;wallPeak:number;chatPeak:number;alertPeak:number;avatarInk:boolean;frames:Record<string,{count:number;p95:number;over50:number;max:number}>;errors:string[]};
let stressState:StressState|undefined;
type AudioState={ready:boolean;mounted:boolean;alert:boolean;contexts:number;started:number;ended:number;closed:number;peak:number;volume:number;running:boolean;errors:string[];voices:number};
let audioState:AudioState|undefined;
const grant=randomBytes(32).toString('hex'),nativeClients=new Set<ServerResponse>();

const dir=mkdtempSync(join(tmpdir(),'overlay-native-stage-')),root=join(dir,'site');
const logPath=join(dir,'obs.log');
let logFd:number|undefined;
let obs:ChildProcess|undefined,host:Awaited<ReturnType<typeof createLiveServer>>|undefined;
let emit:((event:ChatEvent)=>void)|undefined;
const states:Array<{ready:boolean;row:boolean;retained:boolean;font:string;left:number;width:number;avatar:boolean;avatarShared:boolean;chatCue:string;avatarCue:string;wallCue:string;wallMounted:boolean;cueReady:boolean;ua:string;mascot?:string;mascotPixels?:number;avatarRetained?:boolean;error?:string}>=[];
const probe=createServer(async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin','*');
 if(portable&&req.method==='GET'&&req.url?.startsWith('/events?')){
  const url=new URL(req.url,'http://127.0.0.1');
  if(url.searchParams.get('token')!==grant||url.searchParams.get('channel')!=='twitch:garden'){res.writeHead(403).end();return;}
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});res.write(': ready\n\n');nativeClients.add(res);
  req.on('close',()=>nativeClients.delete(res));return;
 }
 if(req.method!=='POST'){res.end();return;}
 let body='';for await(const chunk of req){body+=String(chunk);if(body.length>8192){res.writeHead(413).end();return;}}
 try{const value=JSON.parse(body);if(req.url==='/stress')stressState=value;else if(req.url==='/audio')audioState=value;else{states.push(value);if(states.length>500)states.shift();}}catch{}
 res.writeHead(204).end();
});
async function until(predicate:()=>boolean,label:string,ms=20000){
 const deadline=Date.now()+ms;
 while(Date.now()<deadline){if(predicate())return;if(obs?.exitCode!==null&&obs?.exitCode!==undefined)throw Error('OBS exited: '+obs.exitCode);await delay(100);}
 throw Error('Timed out: '+label);
}
try{
 await new Promise<void>(ok=>probe.listen(0,'127.0.0.1',ok));
 const addr=probe.address();assert.ok(addr&&typeof addr!=='string');
 const stageFile=join(dir,'portable-stage.html');
 if(!portable)cpSync(resolve(import.meta.dirname,'../../dist-demo'),root,{recursive:true});
 const instrument=`<script>
 let firstRow,firstDoc,firstAvatar,last='';
 const send=state=>fetch('http://127.0.0.1:${addr.port}/probe',{method:'POST',body:JSON.stringify(state)}).catch(()=>{});
 window.addEventListener('error',e=>send({error:e.message}));
 setInterval(()=>{
  const chat=document.querySelector('iframe[data-view=chat],.stage-layer-surface[data-view=chat]'),doc=chat?.contentDocument??document;
  const root=f=>f?.contentDocument?.querySelector('#overlay-root')??f?.querySelector('[data-layer-view]');
  const row=root(chat)?.querySelector('.overlay-chat-message[data-message-id]');
  if(row&&!firstRow){firstRow=row;firstDoc=doc;}
  const avatar=document.querySelector('iframe[data-view=avatars],.stage-layer-surface[data-view=avatars]');
  const wall=document.querySelector('iframe[data-view=wall],.stage-layer-surface[data-view=wall]');
  const rect=chat?.getBoundingClientRect();
  const state={ready:!!root(chat),row:!!row,retained:!!row&&firstRow===row&&firstDoc===doc,font:row?doc.defaultView.getComputedStyle(row).fontSize:'',left:rect?.left??0,width:rect?.width??0,avatar:!!root(avatar),avatarShared:root(avatar)?.dataset.stageRelay==='shared',chatCue:root(chat)?.dataset.triggerEffect??'',avatarCue:root(avatar)?.dataset.triggerEffect??'',wallCue:root(wall)?.dataset.triggerEffect??'',wallMounted:!!wall,cueReady:[wall,chat,avatar].every(f=>root(f)?.dataset.cueTransport==='stage'),ua:navigator.userAgent};
  ${mascotProbe?`const canvas=root(avatar)?.querySelector('canvas[data-avatar-scene]');
  if(canvas&&canvas.width&&canvas.height){
   firstAvatar??=canvas;
   state.avatarRetained=firstAvatar===canvas;
   state.mascot=canvas.dataset.avatarMascot;
   const color={sprout:[184,107,75],'crt-buddy':[75,85,99],'lantern-spirit':[60,44,39]}[state.mascot];
   if(color){
    const d=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    let count=0;for(let i=0;i<d.length;i+=4)if(d[i]===color[0]&&d[i+1]===color[1]&&d[i+2]===color[2]&&d[i+3]===255)count++;
    state.mascotPixels=count;
   }
  }`:''}
  const json=JSON.stringify(state);if(json!==last){last=json;send(state);}
 },100);
 </script>`;
 const stressInstrument=stress?`<script>
 const views=${JSON.stringify(stressViews)},watched=new Map(),seen=new Set(),wallSeen=new Set(),errors=[];
 let graphics='WebGL unavailable';
 // Once-only diagnostic, not part of the frame workload.
 try{
  const gl=document.createElement('canvas').getContext('webgl');
  const ext=gl?.getExtension('WEBGL_debug_renderer_info');
  if(gl)graphics=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
 }catch(e){graphics=String(e);}
 let chatPeak=0,wallPeak=0,alertPeak=0,avatarInk=false,started=false;
 const report=()=>fetch('http://127.0.0.1:${addr.port}/stress',{method:'POST',body:JSON.stringify({
  ready:watched.size===views.length,graphics,seen:seen.size,wallSeen:wallSeen.size,chatPeak,wallPeak,alertPeak,avatarInk,errors:errors.slice(0,10),
  frames:Object.fromEntries([...watched].map(([view,v])=>{const a=[...v.frames].sort((x,y)=>x-y);return [view,{count:a.length,p95:a[Math.max(0,Math.ceil(a.length*.95)-1)]??0,over50:a.filter(x=>x>50).length,max:a.at(-1)??0}]}))
 })}).catch(()=>{});
 setInterval(()=>{
  for(const view of views){
   if(watched.has(view))continue;
   const f=document.querySelector('iframe[data-view='+view+']'),doc=f?.contentDocument??document,win=f?.contentWindow??window,root=doc.querySelector('#overlay-root[data-stage-relay=shared], [data-probe-view='+view+'][data-stage-relay=shared], [data-layer-view='+view+'][data-stage-relay=shared]');
   if(!root||!win)continue;
   const v={frames:[],last:0};watched.set(view,v);
   win.addEventListener('error',e=>errors.push(e.message));
   const frame=t=>{if(started&&v.last&&v.frames.length<20000)v.frames.push(t-v.last);v.last=t;win.requestAnimationFrame(frame);};win.requestAnimationFrame(frame);
   if(view==='chat'||view==='wall'){
    const attr=view==='chat'?'data-message-id':'data-wall-item',ids=view==='chat'?seen:wallSeen;
    const collect=node=>{
     if(node.nodeType!==1)return;
     const matches=[node,...node.querySelectorAll('['+attr+']')];
     for(const el of matches){const id=el.getAttribute(attr);if(id?.includes('stress-msg-')){ids.add(id);started=true;}}
    };
    new MutationObserver(records=>{for(const r of records)for(const node of r.addedNodes)collect(node);}).observe(root,{childList:true,subtree:true});
   }
  }
  const root=view=>document.querySelector('iframe[data-view='+view+']')?.contentDocument?.querySelector('#overlay-root,[data-probe-view='+view+']')??document.querySelector('[data-probe-view='+view+'],[data-layer-view='+view+']');
  chatPeak=Math.max(chatPeak,root('chat')?.querySelectorAll('.overlay-chat-message').length??0);
  wallPeak=Math.max(wallPeak,root('wall')?.querySelectorAll('[data-wall-item]').length??0);
  alertPeak=Math.max(alertPeak,root('events')?.querySelectorAll('.overlay-event-alert').length??0);
  if(started&&!avatarInk){const c=root('avatars')?.querySelector('canvas[data-avatar-scene]');if(c?.width&&c?.height){const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;for(let i=3;i<p.length;i+=4)if(p[i]){avatarInk=true;break;}}}
  if(watched.size===views.length)started=true;
  report();
 },1000);
 </script>`:'';
 const audioInstrument=audio?`<script>
 const Native=window.AudioContext,meters=[],errors=[];
 let contexts=0,started=0,ended=0,closed=0,peak=0,volume=0,running=false;
 window.addEventListener('error',e=>errors.push(e.message));
 window.AudioContext=class extends Native{
  constructor(...args){super(...args);contexts++;}
  createGain(){
   const gain=super.createGain(),connect=gain.connect.bind(gain);
   gain.connect=(target,...args)=>{
    const result=connect(target,...args);
    if(target===this.destination){const meter=this.createAnalyser();meter.fftSize=2048;connect(meter);meters.push({meter,context:this,gain});}
    return result;
   };
   return gain;
  }
  createBufferSource(){
   const source=super.createBufferSource(),start=source.start.bind(source);
   source.start=(...args)=>{started++;running=this.state==='running';return start(...args);};
   source.addEventListener('ended',()=>ended++);return source;
  }
  close(){closed++;return super.close();}
 };
 setInterval(()=>{
  for(const {meter,context,gain} of meters){if(context.state!=='running')continue;const pcm=new Float32Array(meter.fftSize);meter.getFloatTimeDomainData(pcm);for(const sample of pcm)peak=Math.max(peak,Math.abs(sample));volume=Math.max(volume,gain.gain.value);}
  fetch('http://127.0.0.1:${addr.port}/audio',{method:'POST',body:JSON.stringify({ready:!!document.querySelector('#stage-root[data-compositor=flat]'),mounted:!!document.querySelector('[data-layer-view=events]'),alert:!!document.querySelector('.overlay-event-alert'),contexts,started,ended,closed,peak,volume,running,errors,voices:speechSynthesis?.getVoices().filter(v=>v.localService).length??0})}).catch(()=>{});
 },50);
 </script>`:'';
 const layout=restoreStageLayout(null),initial=updateStageRegion(layout,'chat',{x:40,y:0,width:60,height:100});
 let url:string|undefined;
 const target={name:'native-probe',format:'landscape'} as const;
 let revision:string|null=null;
 const post=(path:string,value:unknown)=>fetch(host!.address+'/'+path,{method:'POST',headers:{Origin:host!.address,'Content-Type':'application/json'},body:JSON.stringify(value)});
 async function publish(current:typeof layout,enabled:string[],font:number,mascot='builtin'){
  const result=await post('api/stage-layouts',{...target,expected:revision,geometry:{order:current.order,regions:current.regions},presentation:{enabled,appearance:{wall:'wallCueGroup=7&wallTriggers='+encodeURIComponent('raid -> spotlight 8s'),avatars:'avatarCueGroup=7&avatarMascot='+encodeURIComponent(mascot),chat:'chatCueGroup=7&font='+font,events:audio?'eventSound=arcade&eventVolume=35&eventDuration=2&eventMotion=none&eventExit=none':''}}});
  assert.equal(result.status,200);revision=(await result.json()).revision;
 }
 if(portable){
  const snapshot=createPortableStage({
   wall:{...DEFAULT_OPTIONS,wallCueGroup:7,wallTriggerRules:'raid -> spotlight 8s'},
   avatars:{...DEFAULT_OPTIONS,avatarCueGroup:7},
   chat:{...DEFAULT_OPTIONS,chatCueGroup:7,font:36},
   events:{...DEFAULT_OPTIONS,eventCueGroup:7},
  },initial,['wall','avatars','chat','events'],[{platform:'twitch',channel:'garden'}],{provider:'chatterino',grants:[{channel:'twitch:garden',endpoint:'http://127.0.0.1:'+addr.port+'/events?token='+grant}]});
  const html=renderPortableStage(readFileSync(resolve(import.meta.dirname,portableFast?'../../dist-demo/portable-flat-stage.html':'../../dist-demo/portable-stage.html'),'utf8'),snapshot);
  writeFileSync(stageFile,html.replace('</body>',instrument+'</body>'));
  emit=event=>{for(const client of nativeClients)client.write('data: '+JSON.stringify({...event,origin:'live'})+'\n\n');};
 }else{
 writeFileSync(join(root,'stage.html'),readFileSync(join(root,'stage.html'),'utf8').replace('</body>',(stress?stressInstrument:instrument)+'</body>'));
 host=await createLiveServer({port:0,root,restore:false,configPath:join(dir,'channels.json'),oauthFile:join(dir,'oauth.json'),
  source:{connect(input){emit=input.onEvent;input.onStateChange?.('connected');return {close(){}};},emotes:async()=>({complete:true,emotes:{}})},cosmetics:()=>({resolve:async()=>null})});
 const base=host.address+'/';
 assert.equal((await post('api/live/connect',{platform:'twitch',channel:'garden'})).status,200);
 const start=updateStageRegion(layout,'chat',{x:0,y:0,width:50,height:100});
 if(audio){
  const file=join(root,'flat-stage.html');
  writeFileSync(file,readFileSync(file,'utf8').replace('</body>',audioInstrument+'</body>'));
  await publish(start,['events','chat'],24);
  const snapshot=createStageSnapshot(base,[{view:'events',url:'events.html?eventSound=arcade&eventVolume=35&eventDuration=2&eventMotion=none&eventExit=none'},{view:'chat',url:'chat.html?font=24',region:start.regions.chat}]);
  url=stageLiveURL(stageSnapshotURL(base,snapshot),target,true).replace('/stage.html','/flat-stage.html');
 }else if(stress){
  const quadrants={...layout,regions:{wall:{x:0,y:0,width:50,height:50},chat:{x:50,y:0,width:50,height:50},avatars:{x:0,y:50,width:50,height:50},events:{x:50,y:50,width:50,height:50}}};
  const wallQuery=new URLSearchParams('wallMax=100&wallTtl=6&wallSize=32&motion=collide');
  const chatQuery=new URLSearchParams('max=50&ttl=6&font=18&nameplate=floating&messageBg=name-paint&messageOutline=2&letterEnter=typewriter');
  if(stressStyle==='no-typewriter'||stressStyle==='no-typewriter-no-collision')chatQuery.set('letterEnter','none');
  if(stressStyle==='no-collision'||stressStyle==='no-typewriter-no-collision')wallQuery.set('motion','still');
  if(stressStyle==='plain-chat'){chatQuery.set('nameplate','inline');chatQuery.set('messageBg','theme');chatQuery.set('messageOutline','0');chatQuery.set('letterEnter','none');chatQuery.set('enter','none');chatQuery.set('exit','none');chatQuery.set('shadow','none');}
  const snapshot=createStageSnapshot(base,[
   {view:'wall',url:'wall.html?'+wallQuery,region:quadrants.regions.wall},
   {view:'chat',url:'chat.html?'+chatQuery,region:quadrants.regions.chat},
   {view:'avatars',url:'avatars.html?avatarsMax=60&avatarSize=38',region:quadrants.regions.avatars},
   {view:'events',url:'events.html?eventDuration=1&eventMaxQueued=8&eventSound=off',region:quadrants.regions.events},
  ].filter(layer=>stressViews.includes(layer.view)) as Parameters<typeof createStageSnapshot>[1]);
  url=stageSnapshotURL(base,snapshot);
  if(topology==='managed'){
   const file=join(root,'flat-stage.html');
   writeFileSync(file,readFileSync(file,'utf8').replace('</body>',stressInstrument+'</body>'));
   const candidate=new URL(url);candidate.pathname=candidate.pathname.replace(/stage\.html$/,'flat-stage.html');url=candidate.href;
  }else if(topology!=='hosted'){
   // Build only into the disposable site, no production bundle changes.
   await bundleFixture({entryPoints:[resolve(import.meta.dirname,'native-stage-topology-fixture.ts')],outfile:join(root,'topology-fixture.js'),bundle:true,format:'esm',platform:'browser',target:'chrome127',define:{'import.meta.env':'{}'},logLevel:'silent'});
   const page=readFileSync(join(root,'chat.html'),'utf8');
   const styles=[...page.matchAll(/<link rel="stylesheet"[^>]*href="([^"]+)"/g)].map(m=>readFileSync(join(root,m[1]!), 'utf8')).join('\n');
   // The fixture-specific selector rewrite is identical in both modes.
   // Avoid expanding selector lists through string substitution; only the
   // chat-scoped rules above and explicit fixture root sizing are necessary.
   const scoped=styles.replaceAll(':is(body,:where(.stage-layer-surface))','body').replaceAll(':is(#overlay-root,.stage-layer-root)','#overlay-root').replace(/body\[data-view=["']?chat["']?\]\s*#overlay-root/g,'.probe-chat').replace(/body\[data-view=["']?chat["']?\]/g,'body');
   writeFileSync(join(root,'topology-fixture.css'),scoped.replace(/@import[^;]+fonts\.googleapis\.com[^;]+;/g,''));
   const html='<!doctype html><html><head><link rel="stylesheet" href="/topology-fixture.css"><style>html,body{margin:0;width:100%;height:100%;background:transparent;overflow:hidden}.probe-chat{display:flex;flex-direction:column}</style></head><body class="overlay-surface"><script type="module" src="/topology-fixture.js"></script>';
   writeFileSync(join(root,'topology-fixture.html'),html+'<script>if(window===window.top){const script=document.createElement("script");script.textContent='+JSON.stringify(stressInstrument.replace(/^<script>|<\/script>$/g,'')).replaceAll('<','\\u003c')+';document.body.append(script);}</script></body></html>');
   url=base+'topology-fixture.html?topology='+topology;
  }
 }else{
 await publish(start,['wall','chat'],24);
 const snapshot=createStageSnapshot(base,[{view:'wall',url:'wall.html?wallCueGroup=7&wallTriggers='+encodeURIComponent('raid -> spotlight 8s')},{view:'chat',url:'chat.html?font=24',region:start.regions.chat},{view:'avatars',url:'avatars.html',enabled:false}]);
 url=stageLiveURL(stageSnapshotURL(base,snapshot),target,true);
 }
 }
 const config=join(dir,'config','obs-studio'),profile=join(config,'basic/profiles/Probe'),scenes=join(config,'basic/scenes');
 mkdirSync(profile,{recursive:true});mkdirSync(scenes,{recursive:true});
 writeFileSync(join(config,'user.ini'),'[General]\nFirstRun=true\nBrowserHWAccel='+String(hardware)+'\nLastVersion=537001984\n[Basic]\nProfile=Probe\nProfileDir=Probe\nSceneCollection=Probe\nSceneCollectionFile=Probe\nConfigOnNewProfile=false\n[BasicWindow]\nPreviewEnabled=true\n');
 writeFileSync(join(config,'global.ini'),'[General]\nFirstRun=true\nBrowserHWAccel='+String(hardware)+'\n[Video]\nRenderer=OpenGL\n');
 const width=stress?1280:640,height=stress?720:360,fps=stress?30:10;
 writeFileSync(join(profile,'basic.ini'),'[General]\nName=Probe\n[Video]\nBaseCX='+width+'\nBaseCY='+height+'\nOutputCX='+width+'\nOutputCY='+height+'\nFPSCommon='+fps+'\n[Audio]\nSampleRate=48000\nChannelSetup=Stereo\n');
 const src=(name:string,id:string,settings:unknown)=>({name,id,versioned_id:id,uuid:randomUUID(),prev_ver:537001984,settings,enabled:true,volume:1,balance:.5,mixers:0,muted:true});
 const browser=src('Stage','browser_source',{...(portable?{is_local_file:true,local_file:stageFile}:{url}),width,height,...(stress?{fps:30,custom_fps:true}:{}),...(audio?{reroute_audio:true}:{}),shutdown:false,shutdown_when_not_visible:false});
 const scene={...src('Probe','scene',{items:[{name:browser.name,source_uuid:browser.uuid,visible:true,locked:false,rot:0,align:5,bounds_type:0,bounds_align:0,pos:{x:0,y:0},scale:{x:1,y:1},bounds:{x:0,y:0},id:1}],id_counter:1}),canvas_uuid:'6c69626f-6273-4c00-9d88-c5136d61696e'};
 writeFileSync(join(scenes,'Probe.json'),JSON.stringify({name:'Probe',sources:[browser,scene],groups:[],scene_order:[{name:'Probe'}],current_scene:'Probe',current_program_scene:'Probe',current_transition:'Fade',transition_duration:300,transitions:[],quick_transitions:[],saved_projectors:[],resolution:{x:width,y:height},migration_resolution:{x:width,y:height},version:2,canvases:[]}));
 logFd=openSync(logPath,'w');
 const obsArgs=['--multi','--safe-mode','--disable-shutdown-check','--no-updater','--disable-missing-files-check','--collection','Probe','--profile','Probe','--scene','Probe'];
 const env:NodeJS.ProcessEnv={...process.env,HOME:dir,XDG_CONFIG_HOME:join(dir,'config'),XDG_DATA_HOME:join(dir,'data'),XDG_CACHE_HOME:join(dir,'cache'),LIBGL_ALWAYS_SOFTWARE:'1',QT_QPA_PLATFORM:'xcb',LP_NUM_THREADS:'2'};
 if(desktop){assert.ok(process.env.DISPLAY,'Desktop display required');env.XAUTHORITY=process.env.XAUTHORITY??join(process.env.HOME??'','.Xauthority');}
 if(hardware)delete env.LIBGL_ALWAYS_SOFTWARE;
 obs=spawn(desktop?'obs':'xvfb-run',desktop?obsArgs:['-a','-s','-screen 0 1024x768x24','obs',...obsArgs],{detached:true,env,stdio:['ignore',logFd,logFd]});

 if(audio){
  await until(()=>audioState?.ready===true&&audioState.mounted,'managed audio layer',35000);
  const clients=async()=>Number((await (await fetch(host!.address+'/api/live/status')).json()).clients);
  for(let i=0;i<100&&await clients()<1;i++)await delay(100);
  assert.equal(await clients(),1);
  emit!({type:'raid',platform:'twitch',timestamp:Date.now(),channelName:'garden',user:{platform:'twitch',id:'audio-raider',username:'audio-raider'},data:{count:23}});
  await until(()=>!!audioState&&audioState.started===1&&audioState.peak>.005,'native chime PCM',10000);
  assert.ok(audioState!.running);assert.ok(Math.abs(audioState!.volume-.35)<.001);assert.ok(audioState!.peak<=.8*.35+.001);
  await until(()=>audioState?.ended===1,'native chime completion');
  await publish(updateStageRegion(layout,'chat',{x:0,y:0,width:50,height:100}),['chat'],24);
  await until(()=>audioState?.mounted===false&&audioState.closed===1,'event removal closes audio context');
  assert.equal(await clients(),1);assert.deepEqual(audioState!.errors,[]);
  console.log('PASS: managed native Web Audio',JSON.stringify(audioState));
 }else if(stress){
  await until(()=>stressState?.ready===true,'selected mounted native layers',35000);
  const clients=async()=>Number((await (await fetch(host!.address+'/api/live/status')).json()).clients);
  assert.equal(await clients(),1);
  const count=stressSeconds*stressRate,start=performance.now();let sent=0,alerts=0;
  while(sent<count){
   const due=Math.min(count,Math.floor((performance.now()-start)*stressRate/1000)+1);
   for(let n=0;sent<due&&n<8;n++,sent++){
    const id='stress-msg-'+sent,timestamp=Date.now(),user={platform:'twitch' as const,id:'v'+sent%120,username:'viewer'+sent%120,displayName:'Viewer '+sent%120,color:'#9ac8ae'};
    const art=sent%2?'heart':'smile';
    emit!({type:'message',platform:'twitch',channelName:'garden',timestamp,message:{id,platform:'twitch',channelName:'garden',timestamp,user,text:'Hello '+art,fragments:[{type:'text',text:'Hello '},{type:'emote',text:art,emote:{id:art,code:art,url:host!.address+'/assets/'+art+'.svg',provider:'7tv',zeroWidth:false},overlays:[],modifiers:[]}]}});
   }
   if(alerts<Math.floor((performance.now()-start)/500)+1){emit!({type:'raid',platform:'twitch',channelName:'garden',timestamp:Date.now(),user:{platform:'twitch',id:'raider'+alerts,username:'raider'+alerts},data:{count:23}});alerts++;}
   if(sent<count)await delay(Math.max(1,Math.min(20,start+sent*1000/stressRate-performance.now())));
  }
  const elapsedMs=Math.round(performance.now()-start);
  await until(()=>!!stressState&&(!stressViews.includes('chat')||stressState.seen>=count)&&(!stressViews.includes('wall')||stressState.wallSeen>=count)&&(!stressViews.includes('avatars')||stressState.avatarInk)&&(!stressViews.includes('events')||stressState.alertPeak>=1),'native renderer evidence',20000);
  // Always obtain a final report after the producer stops, even for avatar/event-only runs.
  const previous=stressState;await until(()=>stressState!==previous,'final sampling report',10000);
  const drainMs=Math.round(performance.now()-start)-elapsedMs;
  const glLog=readFileSync(logPath,'utf8').split('\n').filter(line=>/OpenGL renderer|Loading up OpenGL|OpenGL loaded|hardware acceleration|CEF Version|obs-browser.*Version/i.test(line)).slice(0,12);
  const result={views:stressViews,style:stressStyle,topology,hardwareRequested:hardware,display:desktop?'desktop':'xvfb',glLog,rate:stressRate,seconds:stressSeconds,sent,alerts,elapsedMs,drainMs,actualRate:Math.round(sent*100000/elapsedMs)/100,clients:await clients(),...stressState};
  assert.equal(result.clients,1);assert.equal(result.seen,stressViews.includes('chat')?count:0);assert.equal(result.wallSeen,stressViews.includes('wall')?count:0);assert.equal(result.avatarInk,stressViews.includes('avatars'));assert.equal(!!result.alertPeak,stressViews.includes('events'));assert.deepEqual(result.errors,[]);
  console.log('PASS: native OBS/CEF stage stress',JSON.stringify(result));
  if(process.env.OBS_STRESS_OUTPUT)writeFileSync(process.env.OBS_STRESS_OUTPUT,JSON.stringify(result,null,2)+'\n');
 }else if(portable){
  await until(()=>states.some(s=>s.cueReady&&s.width===384&&s.left===256&&s.avatar),'native portable stage',35000);
  await until(()=>nativeClients.size===1,'one native stage SSE');
  const raw=parseTwitchIrcLine('@id=portable-native-row;display-name=Viewer;color=#ff55aa;user-id=1 :viewer!viewer@viewer.tmi.twitch.tv PRIVMSG #garden :Native portable stage row');
  emit!(normalizeTwitchIrcFrame(raw!,{channel:'garden',fallbackId:'unused'})!);
  await until(()=>states.some(s=>s.row&&s.font==='36px'),'native portable chat row');
  emit!({type:'raid',platform:'twitch',timestamp:Date.now(),channelName:'garden',user:{platform:'twitch',id:'portable-native-cue',username:'portable-native-cue'},data:{count:23}});
  await until(()=>states.some(s=>s.wallCue==='spotlight'&&s.chatCue==='spotlight'&&s.avatarCue==='confetti'&&s.retained),'native portable coordinated raid');
  assert.equal(nativeClients.size,1);
  assert.ok(!states.some(s=>s.error),JSON.stringify(states.filter(s=>s.error)));
  console.log('PASS: native OBS/CEF Local File, shared paired SSE, retained chat and raid coordination',JSON.stringify(states.at(-1)));
 }else{
 await until(()=>states.some(s=>s.ready&&s.width===320&&!s.avatar),'native initial stage',35000);
 const clients=async()=>Number((await (await fetch(host!.address+'/api/live/status')).json()).clients);
 for(let i=0;i<100&&await clients()<1;i++)await delay(100);
 assert.equal(await clients(),1);
 const raw=parseTwitchIrcLine('@id=native-stage-row;display-name=Viewer;color=#ff55aa;user-id=1 :viewer!viewer@viewer.tmi.twitch.tv PRIVMSG #garden :Native stage row');
 emit!(normalizeTwitchIrcFrame(raw!,{channel:'garden',fallbackId:'unused'})!);
 await until(()=>states.some(s=>s.row&&s.font==='24px'),'native chat row');
 const changed=updateStageRegion(initial,'chat',{x:40,y:0,width:60,height:100});
 await publish(changed,['wall','chat','avatars'],36);
 await until(()=>states.some(s=>s.retained&&s.font==='36px'&&s.left===256&&s.width===384&&s.avatar&&s.avatarShared),'native in-place geometry, appearance and membership');
 assert.equal(await clients(),1,'Three mounted native layers must share one relay socket');
 await until(()=>states.some(s=>s.cueReady),'native stage cue scope');
 if(mascotProbe){
  const mascotRow=parseTwitchIrcLine('@id=native-mascot-row;display-name=Fox;color=#123456;user-id=2 :fox!fox@fox.tmi.twitch.tv PRIVMSG #garden :Native mascot fixture');
  emit!(normalizeTwitchIrcFrame(mascotRow!,{channel:'garden',fallbackId:'unused'})!);
  const evidence:Record<string,number>={};
  for(const mascot of ['sprout','crt-buddy','lantern-spirit']){
   await publish(changed,['wall','chat','avatars'],36,mascot);
   await until(()=>states.at(-1)?.mascot===mascot&&!!states.at(-1)?.mascotPixels&&states.at(-1)?.avatarRetained===true,'native mascot pixels '+mascot);
   evidence[mascot]=states.at(-1)!.mascotPixels!;
  }
  await publish(changed,['wall','chat','avatars'],36);
  await until(()=>states.at(-1)?.mascot==='builtin'&&states.at(-1)?.avatarRetained===true,'native original creature restoration');
  console.log('PASS: native OBS/CEF mascot pixels and retained canvas',JSON.stringify(evidence));
 }

 emit!({type:'raid',platform:'twitch',timestamp:Date.now(),channelName:'garden',user:{platform:'twitch',id:'native-cue',username:'native-cue'},data:{count:23}});
 await until(()=>states.some(s=>s.wallCue==='spotlight'&&s.chatCue==='spotlight'&&s.avatarCue==='confetti'),'native coordinated raid');
 await publish(changed,['chat','avatars'],36);
 await until(()=>states.at(-1)?.wallMounted===false&&states.at(-1)?.chatCue===''&&states.at(-1)?.avatarCue==='','native cue cancellation on authority removal');
 await publish(changed,['chat'],36);
 await until(()=>states.at(-1)?.retained===true&&states.at(-1)?.avatar===false&&states.at(-1)?.font==='36px','native layer teardown');
 assert.ok(!states.some(s=>s.error),JSON.stringify(states.filter(s=>s.error)));
 assert.equal(await clients(),1);
 console.log('PASS: native OBS/CEF',JSON.stringify({...states.at(-1),relayClients:await clients(),stageChoreography:true,authorityRemovalCancels:true}));
 }

}catch(error){
 console.error('Probe states:',JSON.stringify(states.slice(-8)),JSON.stringify(stressState),JSON.stringify(audioState));
 try{console.error(readFileSync(logPath,'utf8').split('\n').slice(-45).join('\n'));}catch{}
 throw error;
}finally{
 if(obs?.pid){
  try{process.kill(-obs.pid,'SIGTERM');}catch{}
  for(let i=0;i<30&&obs.exitCode===null&&obs.signalCode===null;i++)await delay(100);
  try{process.kill(-obs.pid,'SIGKILL');}catch{}
 }
 if(logFd!==undefined)closeSync(logFd);
 await host?.close();
 for(const client of nativeClients)client.end();nativeClients.clear();
 await new Promise<void>(ok=>probe.close(()=>ok()));
 rmSync(dir,{recursive:true,force:true});
}
