import {readOptions,writeOptions,type OverlayEditorView,type OverlayOptions} from './options';
export interface SourceProfile {view:OverlayEditorView;name:string;query:string}
export const PROFILE_VIEWS=['chat','wall','avatars','events'] as const;
export const PROFILE_QUERY_LIMIT=32768;
export function profileKey(view:unknown,name:unknown):string|null {
  return typeof view==='string'&&(PROFILE_VIEWS as readonly string[]).includes(view)&&typeof name==='string'&&/^[a-z0-9][a-z0-9-]{0,47}$/.test(name)?view+':'+name:null;
}
export function normalizeSourceProfile(value:unknown):SourceProfile|null {
  if(!value||typeof value!=='object')return null;
  const {view,name,query}=value as Record<string,unknown>;
  if(!profileKey(view,name)||typeof query!=='string'||query.length>PROFILE_QUERY_LIMIT)return null;
  const canonical=writeOptions(readOptions(query,view as OverlayEditorView),view as OverlayEditorView);
  if(canonical.length>PROFILE_QUERY_LIMIT)return null;
  return {view:view as OverlayEditorView,name:name as string,query:canonical};
}
export function profileSourceUrl(view:OverlayEditorView,name:string):string {
  if(!profileKey(view,name))throw Error('Invalid profile name');
  return view+'.html?'+new URLSearchParams({profile:name});
}
export function profileEndpoint(view:OverlayEditorView,name:string,stream=false):string {
  return '/api/profiles'+(stream?'/stream':'')+'?'+new URLSearchParams({view,name});
}
/** Source pages retain their URL settings until a valid scoped snapshot arrives.
 * EventSource reconnects natively, without polling or a separate JS timer. */
export function subscribeSourceProfile(view:OverlayEditorView,name:string,apply:(settings:OverlayOptions)=>void,status:(state:'connected'|'waiting'|'disconnected')=>void=()=>{}){
  if(!profileKey(view,name))return {dispose(){}};
  const stream=new EventSource(profileEndpoint(view,name,true));
  stream.onmessage=event=>{
    try {
      if(event.data==='null'){status('waiting');return;}
      const profile=normalizeSourceProfile(JSON.parse(event.data));
      if(!profile||profile.view!==view||profile.name!==name)return;
      apply(readOptions(profile.query,view));status('connected');
    }catch{/* ignore malformed frames */}
  };
  stream.onerror=()=>status('disconnected');
  return {dispose(){stream.close();stream.onmessage=null;stream.onerror=null;}};
}
