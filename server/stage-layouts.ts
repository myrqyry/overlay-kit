import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync,unlinkSync,statSync} from 'node:fs';
import type {ServerResponse} from 'node:http';
import {normalizeStageLayoutRecord,stageTargetKey,type StageLayoutRecord,type StageLayoutWrite} from '../src/stage-live-layout';
const MAX_LAYOUTS=64,MAX_STREAMS=64,MAX_BUFFER=65536;
export function createStageLayouts(file?:string){
 const layouts=new Map<string,StageLayoutRecord>(),streams=new Map<ServerResponse,string>();
 if(file)try{
  if(statSync(file).size>MAX_LAYOUTS*65536)throw Error('Stage layout file too large');
  const rows:unknown=JSON.parse(readFileSync(file,'utf8'));
  if(Array.isArray(rows))for(const raw of rows.slice(0,MAX_LAYOUTS)){
   const saved=normalizeStageLayoutRecord(raw);if(saved)layouts.set(stageTargetKey(saved),saved);
  }
 }catch{/* missing or invalid store */}
 function send(res:ServerResponse,value:StageLayoutRecord|null){
  if(res.destroyed||res.writableEnded)return;
  if(res.writableLength>MAX_BUFFER){res.destroy();return;}
  res.write('data: '+JSON.stringify(value)+'\n\n');
 }
 return {
  get(key:string){return layouts.get(key);},
  publish(write:StageLayoutWrite):StageLayoutRecord|null{
   const key=stageTargetKey(write),current=layouts.get(key);
   if((current?.revision??null)!==write.expected)return null;
   const presentation=write.presentation??current?.presentation;
   if(current&&JSON.stringify(current.geometry)===JSON.stringify(write.geometry)&&JSON.stringify(current.presentation)===JSON.stringify(presentation))return current;
   if(!current&&layouts.size>=MAX_LAYOUTS)throw Error('Stage layout limit reached');
   const saved={name:write.name,format:write.format,geometry:write.geometry,revision:randomUUID(),...(presentation?{presentation}:{})};
   const next=new Map(layouts);next.set(key,saved);
   if(file){
    const temp=file+'.tmp';
    try{writeFileSync(temp,JSON.stringify([...next.values()]),{mode:0o600});renameSync(temp,file);}
    catch(error){try{unlinkSync(temp);}catch{}throw error;}
   }
   layouts.set(key,saved);for(const [res,scope] of streams)if(scope===key)send(res,saved);
   return saved;
  },
  subscribe(key:string,res:ServerResponse){
   if(streams.size>=MAX_STREAMS)return false;
   res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store','x-content-type-options':'nosniff','x-accel-buffering':'no'});
   streams.set(res,key);res.on('close',()=>streams.delete(res));send(res,layouts.get(key)??null);return true;
  },
  close(){for(const res of streams.keys())res.end();streams.clear();},
 };
}
