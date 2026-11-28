import type {OverlayOptions} from './options';

export type PreviewFrameUpdate='reload'|'update';

/** Keep studio preview documents alive after their first load. Settings travel
 * over same-origin postMessage so Vite/live sockets and current overlay state
 * are not torn down for every control change. */
export function updatePreviewFrame(
  frame:HTMLIFrameElement,
  url:string,
  settings:OverlayOptions,
  origin:string,
  forceReload=false,
):PreviewFrameUpdate {
  if(forceReload||frame.dataset.previewReady!=='true'||!frame.contentWindow){
    frame.dataset.previewReady='false';
    frame.src=url;
    return 'reload';
  }
  frame.contentWindow.postMessage({type:'overlay-kit-preview-settings',settings},origin);
  return 'update';
}


/** Navigate away from the runtime instead of concealing a running iframe.
 * The old document's pagehide disposes the renderer and sockets. */
export function suspendPreviewFrame(frame:HTMLIFrameElement):void {
  frame.dataset.previewReady='false';
  if(frame.src!=='about:blank')frame.src='about:blank';
}

/** Keep uncommitted input separate from durable settings, and coalesce input
 * bursts into one latest-value update per animation frame. */
export function createFramePreview<T>(send:(value:T)=>void,clock={
  request:(callback:FrameRequestCallback)=>requestAnimationFrame(callback),
  cancel:(handle:number)=>cancelAnimationFrame(handle),
}){
  let pending:T|undefined,frame:number|undefined;
  return {
    queue(value:T){
      pending=value;
      if(frame!==undefined)return;
      frame=clock.request(()=>{
        frame=undefined;
        const value=pending;pending=undefined;
        if(value!==undefined)send(value);
      });
    },
    cancel(){
      if(frame!==undefined)clock.cancel(frame);
      frame=undefined;pending=undefined;
    },
  };
}

// Visual adjustments only. Capacity, lifetime, repeat grouping and animation
// timing can evict content or interrupt existing animation owners.
const LIVE_RANGE_KEYS=new Set<keyof OverlayOptions>([
  'font','usernameSize','size','lineHeight','stroke','maxMessageWidth','spacing','padding',
  'messagePaintBlur','backgroundAlpha','messageOutline','radius','edgeFade','edgeFadePixels',
  'edgeFadeOpacity','edgeFadeHold','edgeFadeSteps','edgeFadePatternSize',
  'wallSize','wallSpeed','wallDistance','avatarSize','eventFont',
]);
export function isLiveRangePreview(key:keyof OverlayOptions):boolean{return LIVE_RANGE_KEYS.has(key);}

/** Renderer configuration is a patch contract; do not reapply unrelated
 * settings (e.g. wall placement or an event's expiration deadline). */
export function diffPreviewSettings<T extends object>(previous:T,next:T):Partial<T>{
  const patch:Partial<T>={};
  for(const key of Object.keys(next) as (keyof T)[])
    if(!Object.is(previous[key],next[key]))patch[key]=next[key];
  return patch;
}
