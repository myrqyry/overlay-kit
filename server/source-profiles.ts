import {readFileSync,writeFileSync,renameSync,unlinkSync,statSync} from 'node:fs';
import type {ServerResponse} from 'node:http';
import {normalizeSourceProfile,profileKey,type SourceProfile} from '../src/source-profiles';

const MAX_PROFILES=64,MAX_STREAMS=64,MAX_BUFFER=131072;
export function createSourceProfiles(file?:string){
  const profiles=new Map<string,SourceProfile>();
  const listeners=new Set<()=>void>();
  const streams=new Map<ServerResponse,string>();
  if(file)try{
    if(statSync(file).size>MAX_PROFILES*65536)throw Error('Profile file too large');
    const values:unknown=JSON.parse(readFileSync(file,'utf8'));
    if(Array.isArray(values))for(const value of values.slice(0,MAX_PROFILES)){
      const profile=normalizeSourceProfile(value);
      if(profile)profiles.set(profileKey(profile.view,profile.name)!,profile);
    }
  }catch{/* absent or invalid file: no profiles loaded */}
  function send(res:ServerResponse,profile:SourceProfile|null){
    if(res.destroyed||res.writableEnded)return;
    if(res.writableLength>MAX_BUFFER){res.destroy();return;}
    res.write('data: '+JSON.stringify(profile)+'\n\n');
  }
  return {
    get(key:string){return profiles.get(key);},
    publish(profile:SourceProfile){
      const key=profileKey(profile.view,profile.name)!;
      if(!profiles.has(key)&&profiles.size>=MAX_PROFILES)throw Error('Profile limit reached');
      if(profiles.get(key)?.query===profile.query)return;
      const next=new Map(profiles);next.set(key,profile);
      if(file){
        const temp=file+'.tmp';
        try{writeFileSync(temp,JSON.stringify([...next.values()]),{mode:0o600});renameSync(temp,file);}
        catch(error){try{unlinkSync(temp);}catch{}throw error;}
      }
      profiles.set(key,profile);
      for(const [res,subscribed] of streams)if(subscribed===key)send(res,profile);
      for(const notify of listeners)notify();
    },
    onChange(notify:()=>void){listeners.add(notify);return ()=>{listeners.delete(notify);};},
    subscribe(key:string,res:ServerResponse){
      if(streams.size>=MAX_STREAMS)return false;
      res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store','x-content-type-options':'nosniff','x-accel-buffering':'no'});
      streams.set(res,key);res.on('close',()=>streams.delete(res));
      send(res,profiles.get(key)??null);return true;
    },
    close(){for(const res of streams.keys())res.end();streams.clear();listeners.clear();},
  };
}
