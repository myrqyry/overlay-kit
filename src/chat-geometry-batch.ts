import {measureMessagePaintGeometry,measureFloatingNameplateNotch} from './renderers';

const paintLayers=':scope > [data-message-paint-outline], :scope > [data-message-paint-layer], :scope > [data-message-paint-surface]';

/** View-owned geometry invalidation. Paint border corrections can change the
 * ring box; finish those writes for all rows before reading any notch geometry.
 * Both phases collect reads across the batch before applying writes. */
export function createChatGeometryBatch(root:HTMLElement) {
  const pending=new Set<HTMLElement>();
  let frame:number|undefined,disposed=false;
  const cancel=()=>{
    if(frame!==undefined){cancelAnimationFrame(frame);frame=undefined;}
  };
  const flush=()=>{
    frame=undefined;
    const rows=[...pending].filter(row=>row.parentElement===root&&row.isConnected);
    pending.clear();
    for(const measure of [measureMessagePaintGeometry,measureFloatingNameplateNotch]){
      const writes=rows.map(measure);
      for(const write of writes)write?.();
    }
  };
  const remove=(row:HTMLElement)=>{
    pending.delete(row);
    if(!pending.size)cancel();
  };
  return {
    invalidate(row:HTMLElement){
      if(disposed||row.parentElement!==root)return;
      if(!row.querySelector(paintLayers)){remove(row);return;}
      if(typeof requestAnimationFrame!=='function'||typeof cancelAnimationFrame!=='function'||!root.isConnected){
        measureMessagePaintGeometry(row)?.();
        measureFloatingNameplateNotch(row)?.();
        return;
      }
      pending.add(row);
      if(frame===undefined)frame=requestAnimationFrame(flush);
    },
    flushNow(){if(!disposed&&pending.size){cancel();flush();}},
    remove,
    dispose(){disposed=true;cancel();pending.clear();},
  };
}
