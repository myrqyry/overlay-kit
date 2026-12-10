import {normalizeSourceProfile,type SourceProfile} from './source-profiles';
import {readOptions,type OverlayEditorView,type OverlayOptions} from './options';
export function createScenePause(playback:{pause():boolean;resume():boolean}){
 let owns=false;
 return {set(paused:boolean){if(paused){if(!owns)owns=playback.pause();}else if(owns){owns=false;playback.resume();}}};
}
export type ObsProfilePacket={state:'disabled'|'connecting'|'ready'|'unavailable';name:string;profile:SourceProfile|null;paused:boolean};
export function subscribeObsSceneProfile(view:OverlayEditorView,name:string,base:OverlayOptions,apply:(options:OverlayOptions)=>void,onPause:(paused:boolean)=>void,onState:(state:string,name:string,hasProfile:boolean)=>void){
 const stream=new EventSource('/api/obs/stream?'+new URLSearchParams({view,name}));
 let last:string|null|undefined,disposed=false;
 const fallback=()=>{if(last!==null){last=null;apply(base);}onPause(false);onState('unavailable',name,false);};
 stream.onmessage=e=>{
  if(disposed)return;
  try{
   const p=JSON.parse(e.data) as ObsProfilePacket;
   if(!p||!['disabled','connecting','ready','unavailable'].includes(p.state)||!/^[a-z0-9][a-z0-9-]{0,47}$/.test(p.name)||typeof p.paused!=='boolean')return;
   const profile=p.profile===null?null:normalizeSourceProfile(p.profile);
   if(p.profile!==null&&(!profile||profile.name!==p.name||profile.view!==view))return;
   if(p.state==='ready'&&p.paused&&view==='events')onPause(true);
   const query=profile?.query??null;
   if(query!==last){last=query;apply(profile?readOptions(query!,view):base);}
   if(p.state!=='ready'||!p.paused||view!=='events')onPause(false);
   onState(p.state,p.name,!!profile);
  }catch{/* invalid packet */}
 };
 stream.onerror=()=>{if(!disposed)fallback();};
 return {dispose(){disposed=true;stream.close();stream.onmessage=null;stream.onerror=null;}};
}
