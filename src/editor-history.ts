interface EditAction<T>{label?:string;group?:keyof T;transaction?:symbol}
interface Entry<T>{before:T;after:T;label:string;transaction?:symbol}
/** Bounded session-local history of normalized flat editor settings.
 * Only consecutive single-option commits may share a sliding time window. */
export function createEditorHistory<T extends object>(initial:T,limit=50,options:{now?:()=>number}={}){
  const past:Entry<T>[]=[],future:Entry<T>[]=[];
  let current={...initial};
  const now=options.now??(()=>performance.now());
  let open:{key:keyof T;at:number}|undefined;
  const seal=()=>{open=undefined;};
  const changed=(a:T,b:T)=>([...new Set([...Object.keys(a),...Object.keys(b)])] as (keyof T)[])
    .filter(key=>Object.hasOwn(a,key)!==Object.hasOwn(b,key)||!Object.is(a[key],b[key]));
  return {
    record(next:T,action:EditAction<T>={}){
      const keys=changed(current,next);
      if(!keys.length){
        if(action.group===undefined||open?.key!==action.group)seal();
        return false;
      }
      const group=!action.transaction&&keys.length===1&&keys[0]===action.group?action.group:undefined;
      const at=now();
      const merge=group!==undefined&&open?.key===group&&Number.isFinite(at)&&at>=open.at&&at-open.at<=400&&past.length>0;
      const after={...next},label=action.label||'Edit settings';
      if(merge){
        const entry=past[past.length-1]!;
        entry.after=after;
        if(!changed(entry.before,after).length){past.pop();seal();}
        else open={key:group,at};
      }else{
        past.push({before:current,after,label,transaction:action.transaction});
        if(past.length>Math.max(1,limit))past.shift();
        open=group!==undefined&&Number.isFinite(at)?{key:group,at}:undefined;
      }
      current=after;future.length=0;return true;
    },
    seal,
    undo(){
      seal();const entry=past.pop();if(!entry)return;
      future.push(entry);current=entry.before;return {...current};
    },
    redo(){
      seal();const entry=future.pop();if(!entry)return;
      past.push(entry);current=entry.after;return {...current};
    },
    canUndo:()=>past.length>0,
    canRedo:()=>future.length>0,
    undoTransaction:()=>past.at(-1)?.transaction,
    redoTransaction:()=>future.at(-1)?.transaction,
    undoLabel:()=>past.at(-1)?.label,
    redoLabel:()=>future.at(-1)?.label,
  };
}
