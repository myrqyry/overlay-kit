import type {OverlayScene} from './scene';
import {observeSurfaceVisibility} from './obs-visibility';

type Entry<T>={id:string;value:T};
/** One bounded visual admission queue. Logical moderation is immediate;
 * hidden sources use the synchronous path rather than a throttled RAF. */
export function createFrameIngestion<T>(root:HTMLElement,scene:OverlayScene<T>,enabled:boolean,onMounted?:(value:T)=>void,onCommitted?:()=>void){
 const pending=new Map<string,Entry<T>>();
 let frame:number|undefined,disposed=false;
 const cancel=()=>{if(frame!==undefined){cancelAnimationFrame(frame);frame=undefined;}};
 const flush=()=>{
  cancel();
  if(!pending.size||disposed)return;
  const entries=[...pending.values()];pending.clear();
  const admitted=scene.emitMany(entries);
  for(const entry of admitted)onMounted?.(entry.value);
  if(admitted.length)onCommitted?.();
 };
 const visibility=enabled?observeSurfaceVisibility(root.ownerDocument,()=>{if(!visibility?.visible())flush();}):undefined;
 const canBatch=()=>enabled&&root.isConnected&&visibility?.visible()&&typeof requestAnimationFrame==='function'&&typeof cancelAnimationFrame==='function';
 const removeMatching=(matches:(entry:Entry<T>)=>boolean)=>{
  let removed=0;
  for(const [id,entry] of pending)if(matches(entry)){pending.delete(id);removed++;}
  if(!pending.size)cancel();
  return removed;
 };
 return {
  has(id:string){return pending.has(id);},
  patch(id:string,edit:(value:T)=>void){const entry=pending.get(id);if(!entry)return false;edit(entry.value);return true;},
  emit(entry:Entry<T>){
   if(disposed||!entry.id||pending.has(entry.id)||scene.hasAny(entry.id))return false;
   if(!canBatch()){flush();const accepted=scene.emit(entry);if(accepted)onMounted?.(entry.value);return accepted;}
   const {maxActive,overflow}=scene.config();
   if(overflow==='drop-new'&&scene.activeCount()+pending.size>=maxActive)return false;
   if(pending.size>=maxActive)pending.delete(pending.keys().next().value!);
   pending.set(entry.id,entry);
   if(frame===undefined)frame=requestAnimationFrame(flush);
   return true;
  },
  flush,
  remove(id:string){return removeMatching(entry=>entry.id===id)>0;},
  removeMatching,
  clear(){pending.clear();cancel();},
  dispose(){disposed=true;pending.clear();cancel();visibility?.dispose();}
 };
}
