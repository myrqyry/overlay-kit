import type {createEditorHistory} from './editor-history';
type Direction='undo'|'redo';
/** Coordinate existing layer histories without adding a second set of settings
 * snapshots. Preflight every member before navigating any of them. */
export function createCoordinatedHistory<K extends string,T extends object>(histories:Record<K,ReturnType<typeof createEditorHistory<T>>>,limit=50){
 type Entry={label:string;token:symbol;members:K[]};
 const past:Entry[]=[],future:Entry[]=[];
 function stack(direction:Direction){return direction==='undo'?past:future;}
 function status(direction:Direction){
  const entry=stack(direction).at(-1);
  const blocked=entry?.members.filter(key=>histories[key][direction==='undo'?'undoTransaction':'redoTransaction']()!==entry.token)??[];
  return {label:entry?.label,available:!!entry&&!blocked.length,blocked};
 }
 return {
  record(next:Record<K,T>,label:string){
   const token=Symbol(label),members=(Object.keys(histories) as K[]).filter(key=>histories[key].record(next[key],{label,transaction:token}));
   if(members.length){past.push({label,token,members});if(past.length>limit)past.shift();future.length=0;}
   return members;
  },
  status,
  navigate(direction:Direction):Partial<Record<K,T>>|undefined{
   if(!status(direction).available)return;
   const entry=stack(direction).pop()!,next:Partial<Record<K,T>>={};
   for(const key of entry.members)next[key]=histories[key][direction]()!;
   stack(direction==='undo'?'redo':'undo').push(entry);return next;
  },
  clear(){past.length=0;future.length=0;},
 };
}
