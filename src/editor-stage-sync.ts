import {normalizeStageLayoutRecord,stageTargetKey,stageLayoutEndpoint,type StageTarget,type StageLayoutRecord,type StageLayoutWrite,type StagePresentation} from './stage-live-layout';
import type {StageLayout,StageGeometry} from './stage-layout';
interface StageSyncAdapter{
 read(target:StageTarget):Promise<StageLayoutRecord|undefined>;
 write(value:StageLayoutWrite):Promise<StageLayoutRecord>;
}
export function createRelayStageSyncAdapter(fetcher:typeof fetch=fetch):StageSyncAdapter{
 async function readResponse(response:Response,target:StageTarget){
  if(!response.ok)throw Error(response.status===409?'Layout changed in another editor. Publish again to resume.':'Layout request failed (HTTP '+response.status+').');
  const value=normalizeStageLayoutRecord(await response.json());
  if(!value||stageTargetKey(value)!==stageTargetKey(target))throw Error('Stage layout response did not match.');
  return value;
 }
 return {
  async read(target){const response=await fetcher(stageLayoutEndpoint(target),{cache:'no-store',signal:AbortSignal.timeout(8000)});return response.status===404?undefined:readResponse(response,target);},
  async write(value){return readResponse(await fetcher('/api/stage-layouts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value),signal:AbortSignal.timeout(8000)}),value);},
 };
}
const geometry=(layout:StageLayout):StageGeometry=>({order:layout.order,regions:layout.regions});
const sameGeometry=(a:StageGeometry,b:StageGeometry)=>JSON.stringify(a)===JSON.stringify(b);
export function createStageSyncSession(adapter:StageSyncAdapter,changed:()=>void){
 let target:StageTarget|undefined,saved:StageLayoutRecord|undefined,pending:{geometry:StageGeometry;presentation?:StagePresentation}|undefined;
 let attached=false,busy=false,error='';
 async function flush(initial=false){
  if(busy||!target)return;
  const scope=target;
  busy=true;changed();
  try{
   if(initial)saved=await adapter.read(scope);
   while(attached&&pending){
    const next=pending;pending=undefined;
    if(saved&&sameGeometry(next.geometry,saved.geometry)&&(!next.presentation||JSON.stringify(next.presentation)===JSON.stringify(saved.presentation)))continue;
    const result=await adapter.write({...scope,expected:saved?.revision??null,...next});
    if(stageTargetKey(result)!==stageTargetKey(scope)||!sameGeometry(result.geometry,next.geometry)||(next.presentation&&JSON.stringify(result.presentation)!==JSON.stringify(next.presentation)))throw Error('Stage layout response did not match.');
    saved=result;
   }
  }catch(e){attached=false;pending=undefined;error=e instanceof Error?e.message:'Stage layout sync failed.';}
  finally{busy=false;changed();}
 }
 return {
  state:()=>({target,saved,attached,busy,error}),
  async start(scope:StageTarget,layout:StageLayout,presentation?:StagePresentation){
   if(busy||attached||scope.format!==layout.format)return;
   target=scope;saved=undefined;error='';attached=true;pending={geometry:geometry(layout),...(presentation?{presentation}:{})};await flush(true);
  },
  commit(layout:StageLayout,presentation?:StagePresentation){
   if(!attached||!target||layout.format!==target.format)return;
   pending={geometry:geometry(layout),...(presentation?{presentation}:{})};void flush();
  },
  stop(){attached=false;pending=undefined;changed();},
 };
}
