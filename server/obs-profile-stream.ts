import type {ServerResponse} from 'node:http';
import type {OverlayEditorView} from '../src/options';
import {profileKey} from '../src/source-profiles';
import type {ObsProfilePacket} from '../src/obs-scene-profile';
import type {createSourceProfiles} from './source-profiles';
import {createObsSceneClient,selectObsScene,type ObsSceneConfig,type ObsSceneState} from './obs-scenes';
/** Only derived profile data crosses the browser boundary, never raw OBS
 * scene names, authentication, or arbitrary RPC requests. */
export function createObsProfileStream(profiles:ReturnType<typeof createSourceProfiles>,config?:ObsSceneConfig){
 const streams=new Map<ServerResponse,{view:OverlayEditorView;name:string;last?:string}>();
 let state:ObsSceneState={state:'connecting',scene:null};
 function refresh(){
  for(const [res,entry] of streams){
   if(res.destroyed||res.writableEnded){streams.delete(res);continue;}
   const selected=selectObsScene(config,state.scene,entry.view,entry.name);
   const mapped=profiles.get(profileKey(entry.view,selected.name)!);
   const profile=mapped??profiles.get(profileKey(entry.view,entry.name)!);
   const packet:ObsProfilePacket={state:config?state.state:'disabled',name:profile?.name??selected.name,profile:profile??null,paused:selected.paused};
   const text='data: '+JSON.stringify(packet)+'\n\n';
   if(text===entry.last)continue;
   if(res.writableLength+Buffer.byteLength(text)>131072){res.destroy();streams.delete(res);continue;}
   entry.last=text;res.write(text);
  }
 }
 const unsubscribe=profiles.onChange(refresh);
 const client=config?createObsSceneClient(config,next=>{state=next;refresh();}):undefined;
 return {
  subscribe(view:OverlayEditorView,name:string,res:ServerResponse){
   if(streams.size>=64)return false;
   res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store','x-content-type-options':'nosniff','x-accel-buffering':'no'});
   streams.set(res,{view,name});res.on('close',()=>streams.delete(res));refresh();return true;
  },
  close(){client?.close();unsubscribe();for(const res of streams.keys())res.end();streams.clear();},
 };
}
