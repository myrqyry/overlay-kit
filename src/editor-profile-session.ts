import type {OverlayEditorView} from './options';
import {normalizeSourceProfile,profileKey,profileSourceUrl,type SourceProfile} from './source-profiles';
import {browserProfileSourceUrl,listBrowserSourceProfiles,readBrowserSourceProfile,publishBrowserSourceProfile,deleteBrowserSourceProfile} from './browser-source-profiles';
import type {ViewerSource} from './channel-choice';

type ProfileAdapter={
 save(value:SourceProfile,expected:string|null):SourceProfile|Promise<SourceProfile>;
 link(value:SourceProfile,sources:readonly ViewerSource[]):string;
 recovery?:{
  read(view:OverlayEditorView,name:string):SourceProfile|undefined;
  list(view:OverlayEditorView):SourceProfile[];
  remove(value:SourceProfile):void;
 };
};
export function createBrowserProfileAdapter():ProfileAdapter{
 return {
  save:publishBrowserSourceProfile,
  link:browserProfileSourceUrl,
  recovery:{read:readBrowserSourceProfile,list:listBrowserSourceProfiles,
   remove:value=>deleteBrowserSourceProfile(value.view,value.name,value.query)},
 };
}
export function createRelayProfileAdapter(fetcher:typeof fetch=fetch):ProfileAdapter{
 return {
  async save(value){
   const response=await fetcher('/api/profiles',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
   if(!response.ok)throw Error('Could not save profile (HTTP '+response.status+')');
   const saved=normalizeSourceProfile(await response.json());
   if(!saved)throw Error('Profile response did not match');
   return saved;
  },
  link:value=>profileSourceUrl(value.view,value.name),
 };
}
type Attachment={name:string;saved?:SourceProfile;pending?:SourceProfile;busy:boolean;attached:boolean;error:string};
export type EditorProfileState=Readonly<{name:string;saved?:SourceProfile;busy:boolean;attached:boolean;error:string}>;
/** The editor owns draft appearance; this module owns explicitly attached
 * profile lifetimes and serialized saves. Recovery uses the saved snapshot,
 * never the editor's possibly newer/stale draft. */
export function createEditorProfileSession(adapterFor:()=>ProfileAdapter|undefined,changed:()=>void){
 const entries=new Map<OverlayEditorView,Attachment>(),names=new Map<OverlayEditorView,string>();
 const idle=(view:OverlayEditorView)=>!entries.get(view)?.busy&&!entries.get(view)?.attached;
 function state(view:OverlayEditorView):EditorProfileState{
  const entry=entries.get(view);
  return {name:entry?.name??names.get(view)??'main',saved:entry?.saved?{...entry.saved}:undefined,busy:!!entry?.busy,attached:!!entry?.attached,error:entry?.error??''};
 }
 async function flush(view:OverlayEditorView,entry:Attachment,adapter:ProfileAdapter){
  if(entry.busy)return;
  entry.busy=true;changed();
  try{
   while(entry.pending&&entry.attached){
    const snapshot=entry.pending;entry.pending=undefined;
    if(snapshot.query===entry.saved?.query){
     if(adapter.recovery&&adapter.recovery.read(view,entry.name)?.query!==entry.saved.query)throw Error('Profile changed; load its saved version first');
     continue;
    }
    const saved=await adapter.save(snapshot,entry.saved?.query??null);
    if(saved.view!==view||saved.name!==entry.name||saved.query!==snapshot.query)throw Error('Profile response did not match');
    entry.saved=saved;entry.error='';
   }
  }catch(error){
   entry.attached=false;entry.pending=undefined;
   if(adapter.recovery){try{entry.saved=adapter.recovery.read(view,entry.name);}catch{entry.saved=undefined;}}
   entry.error=(error instanceof Error?error.message:'Profile save failed')+(adapter.recovery?' · syncing stopped; load saved profile to resume.':' · syncing stopped; publish again to retry.');
  }finally{entry.busy=false;changed();}
 }
 function commit(view:OverlayEditorView,query:string){
  const entry=entries.get(view),adapter=adapterFor();
  if(!adapter||!entry?.attached)return;
  entry.pending={view,name:entry.name,query};void flush(view,entry,adapter);
 }
 return {
  state,commit,
  rename(view:OverlayEditorView,name:string){
   if(!idle(view))return;
   names.set(view,name);if(entries.get(view)?.name!==name)entries.delete(view);changed();
  },
  publish(view:OverlayEditorView,name:string,query:string){
   if(!adapterFor()||!idle(view)||!profileKey(view,name))return;
   names.set(view,name);entries.set(view,{name,busy:false,attached:true,error:''});commit(view,query);
  },
  resume(view:OverlayEditorView,name:string):SourceProfile|undefined{
   const recovery=adapterFor()?.recovery;
   if(!recovery||!idle(view)||!profileKey(view,name))return;
   const saved=recovery.read(view,name);
   if(!saved)throw Error('Saved profile no longer exists');
   names.set(view,name);entries.set(view,{name,saved,busy:false,attached:true,error:''});changed();
   return {...saved};
  },
  stop(view:OverlayEditorView){
   const entry=entries.get(view);if(!entry)return;
   entry.attached=false;entry.pending=undefined;changed();
  },
  list(view:OverlayEditorView):SourceProfile[]{return adapterFor()?.recovery?.list(view)??[];},
  remove(saved:SourceProfile){
   const recovery=adapterFor()?.recovery;if(!recovery||!idle(saved.view))return;
   recovery.remove(saved);if(entries.get(saved.view)?.name===saved.name)entries.delete(saved.view);changed();
  },
  link(view:OverlayEditorView,sources:readonly ViewerSource[]):string|undefined{
   const saved=entries.get(view)?.saved;return saved?adapterFor()?.link(saved,sources):undefined;
  },
 };
}
