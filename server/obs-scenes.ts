import {createHash} from 'node:crypto';
import {WebSocket} from 'ws';
import {profileKey} from '../src/source-profiles';
import type {OverlayEditorView} from '../src/options';
type SceneRule=Partial<Record<OverlayEditorView,string>>&{pauseAlerts?:boolean};
export interface ObsSceneConfig {port:number;password?:string;scenes:ReadonlyMap<string,SceneRule>}
export type ObsSceneState={state:'connecting'|'ready'|'unavailable';scene:string|null};
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const sceneName=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=256&&!/[\u0000-\u001f\u007f]/.test(v);
export function readObsSceneConfig(env:NodeJS.ProcessEnv):ObsSceneConfig|undefined{
 if(env.OVERLAY_OBS_ENABLED!=='1')return;
 const port=Number(env.OVERLAY_OBS_PORT??4455),password=env.OVERLAY_OBS_PASSWORD,raw=env.OVERLAY_OBS_SCENES??'{}';
 if(!Number.isInteger(port)||port<1024||port>65535||raw.length>32768||(password?.length??0)>1024)throw Error('Invalid local OBS configuration');
 let value:unknown;try{value=JSON.parse(raw);}catch{throw Error('Invalid OBS scene mapping JSON');}
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid OBS scene mapping');
 const entries=Object.entries(value);if(entries.length>64)throw Error('OBS scene mapping limit exceeded');
 const scenes=new Map<string,SceneRule>();
 for(const [name,v] of entries){
  if(!sceneName(name)||!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid OBS scene mapping');
  const rule:SceneRule={};
  for(const [key,x] of Object.entries(v)){
   if(key==='pauseAlerts'&&typeof x==='boolean')rule.pauseAlerts=x;
   else if(profileKey(key,x))rule[key as OverlayEditorView]=x as string;
   else throw Error('Invalid OBS scene profile mapping');
  }
  scenes.set(name,rule);
 }
 return {port,password,scenes};
}
export function selectObsScene(config:ObsSceneConfig|undefined,scene:string|null,view:OverlayEditorView,fallback:string){
 const rule=scene===null?undefined:config?.scenes.get(scene);
 return {name:rule?.[view]??fallback,paused:view==='events'&&rule?.pauseAlerts===true};
}
const hash=(s:string)=>createHash('sha256').update(s).digest('base64');
/** Read-only OBS v5 observer. No arbitrary request interface, credentials in
 * URLs or browser packets. One socket and one deadline/retry timer. */
export function createObsSceneClient(config:ObsSceneConfig,update:(state:ObsSceneState)=>void){
 let closed=false,ws:WebSocket|undefined,timer:ReturnType<typeof setTimeout>|undefined,attempt=0,sequence=0;
 let state:ObsSceneState={state:'connecting',scene:null};
 const publish=(next:ObsSceneState)=>{if(state.state!==next.state||state.scene!==next.scene){state=next;update(next);}};
 const stopTimer=()=>{clearTimeout(timer);timer=undefined;};
 const later=(fn:()=>void,ms:number)=>{stopTimer();timer=setTimeout(fn,ms);timer.unref();};
 function connect(){
  if(closed)return;
  publish({state:'connecting',scene:null});
  const socket=new WebSocket('ws://127.0.0.1:'+config.port,'obswebsocket.json',{maxPayload:65536,handshakeTimeout:5000,followRedirects:false});
  ws=socket;
  let phase=0,request:string|undefined,sceneRevision=0,requestRevision=0,pong=true,collectionChanging=false;
  const current=()=>!closed&&ws===socket;
  const send=(op:number,d:object)=>{if(current()&&socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify({op,d}));};
  const deadline=()=>later(()=>{if(current())socket.terminate();},5000);
  const health=()=>later(()=>{
   if(!current())return;
   if(!pong){socket.terminate();return;}
   pong=false;socket.ping();health();
  },15000);
  const query=()=>{request='scene-'+(++sequence);requestRevision=sceneRevision;send(6,{requestType:'GetCurrentProgramScene',requestId:request});deadline();};
  const ready=(scene:string)=>{attempt=0;publish({state:'ready',scene});};
  deadline();
  socket.on('pong',()=>{pong=true;});
  socket.on('error',()=>{/* close owns recovery */});
  socket.on('message',(raw,binary)=>{
   if(!current()||binary)return;
   let p:Record<string,unknown>;try{p=record(JSON.parse(String(raw)));}catch{return;}
   const d=record(p.d);
   if(phase===0&&p.op===0){
    if(typeof d.rpcVersion!=='number'||d.rpcVersion<1){socket.close(1002);return;}
    let authentication:string|undefined;
    if(d.authentication!==undefined){
     const a=record(d.authentication);
     if(typeof a.salt!=='string'||typeof a.challenge!=='string'||a.salt.length>256||a.challenge.length>256||config.password===undefined){socket.close(4009);return;}
     authentication=hash(hash(config.password+a.salt)+a.challenge);
    }
    phase=1;send(1,{rpcVersion:1,eventSubscriptions:6,...(authentication?{authentication}:{})});deadline();
   }else if(phase===1&&p.op===2){
    if(d.negotiatedRpcVersion!==1){socket.close(4010);return;}
    phase=2;query();
   }else if(phase===2&&p.op===5){
    const e=record(d.eventData);
    if(d.eventType==='CurrentSceneCollectionChanging'){
     collectionChanging=true;sceneRevision++;request=undefined;publish({state:'connecting',scene:null});health();
    }else if(d.eventType==='CurrentSceneCollectionChanged'){
     collectionChanging=false;sceneRevision++;query();
    }else if(!collectionChanging&&d.eventType==='CurrentProgramSceneChanged'&&sceneName(e.sceneName)){
     sceneRevision++;ready(e.sceneName);
    }else if(!collectionChanging&&d.eventType==='SceneNameChanged'&&e.oldSceneName===state.scene&&sceneName(e.sceneName)){
     sceneRevision++;ready(e.sceneName);
    }
   }else if(phase===2&&p.op===7&&request&&d.requestId===request&&d.requestType==='GetCurrentProgramScene'){
    request=undefined;
    const name=record(d.responseData).currentProgramSceneName;
    if(requestRevision===sceneRevision){
     if(record(d.requestStatus).result===true&&sceneName(name))ready(name);
     else publish({state:'unavailable',scene:null});
    }
    health();
   }
  });
  socket.on('close',code=>{
   if(!current())return;
   ws=undefined;stopTimer();publish({state:'unavailable',scene:null});
   // Authentication failure, unsupported RPC and deliberate server kick
   // require an operator restart, never a reconnect storm.
   if([4009,4010,4011].includes(code))return;
   later(connect,Math.min(30000,1000*2**Math.min(attempt++,5)));
  });
 }
 update(state);connect();
 return {close(){if(closed)return;closed=true;stopTimer();const old=ws;ws=undefined;old?.terminate();}};
}
