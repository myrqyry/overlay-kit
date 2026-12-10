import type {ServerResponse} from 'node:http';
import type {LocalAction} from '../src/local-actions';
import {profileKey} from '../src/source-profiles';
/** No persistent action log, queue, replay ID, or arbitrary RPC. */
export function createLocalActions(){
 const streams=new Map<ServerResponse,string>();
 let windowStarted=performance.now(),count=0;
 return {
  subscribe(view:string,target:string,res:ServerResponse){
   const key=profileKey(view,target);if(!key||streams.size>=64)return false;
   res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store','x-content-type-options':'nosniff','x-accel-buffering':'no'});
   streams.set(res,key);res.on('close',()=>streams.delete(res));res.write('data: {"type":"ready"}\n\n');return true;
  },
  dispatch(action:LocalAction){
   const now=performance.now();if(now-windowStarted>=1000){windowStarted=now;count=0;}
   if(count>=20)return -1;count++;
   const key=profileKey(action.view,action.target),text='data: '+JSON.stringify({...action,issuedAt:Date.now()})+'\n\n';let delivered=0;
   for(const [res,scope] of streams){
    if(res.destroyed||res.writableEnded){streams.delete(res);continue;}
    if(scope!==key)continue;
    if(res.writableLength+Buffer.byteLength(text)>16384){res.destroy();streams.delete(res);continue;}
    res.write(text);delivered++;
   }
   return delivered;
  },
  close(){for(const res of streams.keys())res.end();streams.clear();},
 };
}
