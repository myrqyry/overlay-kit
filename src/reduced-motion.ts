const QUERY='(prefers-reduced-motion: reduce)';
type State={factory:Window['matchMedia'];media:MediaQueryList;matches:boolean;listeners:Set<()=>void>;detach?:()=>void};
const states=new WeakMap<Window,State>();
function stateFor(win:Window|null|undefined):State|undefined{
  if(!win)return;
  const factory=win.matchMedia;
  const old=states.get(win);
  if(old&&old.factory===factory)return old;
  if(typeof factory!=='function')return;
  const media=factory.call(win,QUERY);
  const state:State={factory,media,matches:media.matches,listeners:new Set()};
  states.set(win,state);
  return state;
}
/** One live media-query object per browser realm, with no polling or eager listeners. */
export function prefersReducedMotion(win:Window|null|undefined=typeof window==='undefined'?null:window):boolean{
  const state=stateFor(win);
  return state?(state.detach?state.matches:state.media.matches):false;
}
/** Share one native change listener for active consumers; last owner detaches it. */
export function subscribeReducedMotion(win:Window|null|undefined,callback:()=>void):()=>void{
  const state=stateFor(win);
  if(!state)return ()=>{};
  const listener=()=>callback();
  state.listeners.add(listener);
  if(state.listeners.size===1){
    // Native change notifications own the cached value while subscribed.
    // Repeated native matches reads during frame callbacks can interfere
    // with change-event delivery in Chromium's media emulation.
    state.matches=state.media.matches;
    const notify=(event?:MediaQueryListEvent)=>{
      state.matches=typeof event?.matches==='boolean'?event.matches:state.media.matches;
      for(const fn of [...state.listeners])if(state.listeners.has(fn))fn();
    };
    const media=state.media;
    if(typeof media.addEventListener==='function'&&typeof media.removeEventListener==='function'){
      media.addEventListener('change',notify);state.detach=()=>media.removeEventListener('change',notify);
    }else if(typeof media.addListener==='function'&&typeof media.removeListener==='function'){
      media.addListener(notify);state.detach=()=>media.removeListener(notify);
    }
  }
  return ()=>{
    if(!state.listeners.delete(listener))return;
    if(!state.listeners.size){state.detach?.();state.detach=undefined;}
  };
}
