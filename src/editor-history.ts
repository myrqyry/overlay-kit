/** Bounded session-local history of normalized flat editor settings. */
export function createEditorHistory<T extends object>(initial:T,limit=50){
  const past:T[]=[],future:T[]=[];
  let current={...initial};
  const same=(a:T,b:T)=>Object.keys(a).length===Object.keys(b).length&&
    (Object.keys(a) as (keyof T)[]).every(key=>Object.is(a[key],b[key]));
  return {
    record(next:T){
      if(same(current,next))return false;
      past.push(current);if(past.length>Math.max(1,limit))past.shift();
      current={...next};future.length=0;return true;
    },
    undo(){
      const previous=past.pop();if(!previous)return;
      future.push(current);current=previous;return {...current};
    },
    redo(){
      const next=future.pop();if(!next)return;
      past.push(current);current=next;return {...current};
    },
    canUndo:()=>past.length>0,
    canRedo:()=>future.length>0,
  };
}
