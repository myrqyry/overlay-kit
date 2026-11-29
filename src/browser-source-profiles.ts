import {readOptions,type OverlayEditorView,type OverlayOptions} from './options';
import {normalizeSourceProfile,profileKey,type SourceProfile} from './source-profiles';
import {withViewerSources,type ViewerSource} from './channel-choice';
export const BROWSER_PROFILE_PREFIX='overlay-kit-source-profile-v1:';
const CHANGE='overlay-kit-source-profile-change',MAX_PROFILES=64;
function keyFor(view:OverlayEditorView,name:string){
 const key=profileKey(view,name);if(!key)throw Error('Invalid source profile');
 return BROWSER_PROFILE_PREFIX+key;
}
export function browserProfileSourceUrl(value:SourceProfile,sources:readonly ViewerSource[]){
 const profile=normalizeSourceProfile(value);if(!profile)throw Error('Invalid source profile');
 const params=new URLSearchParams(profile.query);
 params.set('profile',profile.name);params.set('profileMode','browser');
 return withViewerSources(profile.view+'.html?'+params,sources);
}
export function readBrowserSourceProfile(view:OverlayEditorView,name:string):SourceProfile|undefined{
 const key=keyFor(view,name),raw=localStorage.getItem(key);
 if(raw===null)return;
 try{const profile=normalizeSourceProfile(JSON.parse(raw));if(profile?.view===view&&profile.name===name)return profile;}catch{}
}
export function listBrowserSourceProfiles(view:OverlayEditorView):SourceProfile[]{
 const result:SourceProfile[]=[],prefix=BROWSER_PROFILE_PREFIX+view+':';
 for(let i=0;i<localStorage.length;i++){
  const key=localStorage.key(i);if(!key?.startsWith(prefix))continue;
  const name=key.slice(prefix.length);if(!profileKey(view,name))continue;
  const profile=readBrowserSourceProfile(view,name);if(profile)result.push(profile);
 }
 return result.sort((a,b)=>a.name.localeCompare(b.name));
}
export function deleteBrowserSourceProfile(view:OverlayEditorView,name:string,expectedQuery:string){
 const key=keyFor(view,name);
 if(readBrowserSourceProfile(view,name)?.query!==expectedQuery)throw Error('Profile changed; reload its saved version first');
 localStorage.removeItem(key);window.dispatchEvent(new CustomEvent(CHANGE,{detail:key}));
}
export function publishBrowserSourceProfile(value:SourceProfile,expectedQuery?:string|null):SourceProfile{
 const profile=normalizeSourceProfile(value);if(!profile)throw Error('Invalid source profile');
 const key=keyFor(profile.view,profile.name),serialized=JSON.stringify(profile);
 const old=localStorage.getItem(key);
 if(expectedQuery!==undefined&&(expectedQuery===null?old!==null:readBrowserSourceProfile(profile.view,profile.name)?.query!==expectedQuery))
  throw Error('Profile changed or already exists; load its saved version first');
 if(old===serialized)return profile;
 if(old===null){
  let count=0;for(let i=0;i<localStorage.length;i++)if(localStorage.key(i)?.startsWith(BROWSER_PROFILE_PREFIX))count++;
  if(count>=MAX_PROFILES)throw Error('Browser profile limit reached');
 }
 localStorage.setItem(key,serialized);
 window.dispatchEvent(new CustomEvent(CHANGE,{detail:key}));
 return profile;
}
/** Same-origin and browser-profile only. Preserve the URL snapshot until a
 * valid named record exists, and retain the last valid state if removed. */
export function subscribeBrowserSourceProfile(view:OverlayEditorView,name:string,apply:(settings:OverlayOptions)=>void,status:(state:'connected'|'waiting'|'disconnected')=>void=()=>{}){
 const key=keyFor(view,name);let previous:string|undefined;
 const refresh=()=>{
  try{
   const raw=localStorage.getItem(key);
   if(raw===null){status('waiting');return;}
   const profile=normalizeSourceProfile(JSON.parse(raw));
   if(!profile||profile.view!==view||profile.name!==name){status('disconnected');return;}
   if(previous!==profile.query){apply(readOptions(profile.query,view));previous=profile.query;}
   status('connected');
  }catch{status('disconnected');}
 };
 const onStorage=(event:StorageEvent)=>{if(event.key===key||event.key===null)refresh();};
 const onChange=(event:Event)=>{if((event as CustomEvent).detail===key)refresh();};
 window.addEventListener('storage',onStorage);window.addEventListener(CHANGE,onChange);
 refresh();
 return {dispose(){window.removeEventListener('storage',onStorage);window.removeEventListener(CHANGE,onChange);}};
}
