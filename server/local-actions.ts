import type {ServerResponse} from 'node:http';
import type {LocalAction} from '../src/local-actions';
import {profileKey} from '../src/source-profiles';
export interface LocalTargetState {
 view:string;
 target:string;
 connections:number;
 connectedAt:number;
 paused:boolean;
 muted:boolean;
 lastActionAt:number|null;
 lastAction:string|null;
}
/** No persistent action log, queue, replay ID, or arbitrary RPC. */
export function createLocalActions(){
 const streams=new Map<ServerResponse,{key:string;view:string;target:string;connectedAt:number}>();
 const states=new Map<string,{paused:boolean;muted:boolean;lastActionAt:number|null;lastAction:string|null}>();
 let windowStarted=performance.now(),count=0;
 function pruneKeyIfEmpty(key:string){
  for(const meta of streams.values())if(meta.key===key)return;
  states.delete(key);
 }
 return {
  subscribe(view:string,target:string,res:ServerResponse){
   const key=profileKey(view,target);if(!key||streams.size>=64)return false;
   res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store','x-content-type-options':'nosniff','x-accel-buffering':'no'});
   streams.set(res,{key,view,target,connectedAt:Date.now()});
   if(!states.has(key))states.set(key,{paused:false,muted:false,lastActionAt:null,lastAction:null});
   res.on('close',()=>{streams.delete(res);pruneKeyIfEmpty(key);});
   res.write('data: {"type":"ready"}\n\n');return true;
  },
  dispatch(action:LocalAction){
   const now=performance.now();if(now-windowStarted>=1000){windowStarted=now;count=0;}
   if(count>=20)return -1;count++;
   const issuedAt=Date.now();
   const key=profileKey(action.view,action.target),text='data: '+JSON.stringify({...action,issuedAt})+'\n\n';let delivered=0;
   for(const [res,meta] of streams){
    if(res.destroyed||res.writableEnded){streams.delete(res);pruneKeyIfEmpty(meta.key);continue;}
    if(meta.key!==key)continue;
    if(res.writableLength+Buffer.byteLength(text)>16384){res.destroy();streams.delete(res);pruneKeyIfEmpty(meta.key);continue;}
    res.write(text);delivered++;
   }
   if(delivered>0&&key){
    const state=states.get(key)??{paused:false,muted:false,lastActionAt:null,lastAction:null};
    if(action.action==='pause')state.paused=true;
    else if(action.action==='resume')state.paused=false;
    else if(action.action==='mute')state.muted=true;
    else if(action.action==='unmute')state.muted=false;
    state.lastActionAt=issuedAt;state.lastAction=action.action;
    states.set(key,state);
   }
   return delivered;
  },
  listTargets():LocalTargetState[]{
   const grouped=new Map<string,{view:string;target:string;connections:number;connectedAt:number}>();
   for(const [res,meta] of streams){
    if(res.destroyed||res.writableEnded){streams.delete(res);pruneKeyIfEmpty(meta.key);continue;}
    const existing=grouped.get(meta.key);
    if(existing){existing.connections++;if(meta.connectedAt<existing.connectedAt)existing.connectedAt=meta.connectedAt;}
    else grouped.set(meta.key,{view:meta.view,target:meta.target,connections:1,connectedAt:meta.connectedAt});
   }
   return [...grouped.entries()].map(([key,info])=>{
    const state=states.get(key)??{paused:false,muted:false,lastActionAt:null,lastAction:null};
    return {...info,...state};
   }).sort((a,b)=>a.view.localeCompare(b.view)||a.target.localeCompare(b.target));
  },
  close(){for(const res of streams.keys())res.end();streams.clear();states.clear();},
 };
}
