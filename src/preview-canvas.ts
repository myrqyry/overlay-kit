import type {OverlayEditorView} from './options';

export type PreviewBackdrop='checker'|'dark'|'light'|'busy'|'green';
export interface PreviewCanvas {
  mode:'responsive'|'fixed';
  width:number;
  height:number;
  backdrop:PreviewBackdrop;
}
const VIEWS=['wall','chat','avatars','events'] as const;
const BACKDROPS:readonly PreviewBackdrop[]=['checker','dark','light','busy','green'];
const dimension=(value:unknown,fallback:number)=>
  typeof value==='number'&&Number.isFinite(value)?Math.max(64,Math.min(4096,Math.round(value))):fallback;

export function normalizePreviewCanvas(raw:unknown):PreviewCanvas {
  const data=raw&&typeof raw==='object'?raw as Partial<PreviewCanvas>:{};
  return {
    mode:data.mode==='fixed'?'fixed':'responsive',
    width:dimension(data.width,1280),height:dimension(data.height,720),
    backdrop:BACKDROPS.includes(data.backdrop as PreviewBackdrop)?data.backdrop!:'checker',
  };
}
export function restorePreviewCanvases(raw:unknown):Record<OverlayEditorView,PreviewCanvas>{
  const data=raw&&typeof raw==='object'?raw as Partial<Record<OverlayEditorView,unknown>>:{};
  return Object.fromEntries(VIEWS.map(view=>[view,normalizePreviewCanvas(data[view])])) as Record<OverlayEditorView,PreviewCanvas>;
}
export function fitPreviewScale(availableWidth:number,availableHeight:number,width:number,height:number):number{
  if(![availableWidth,availableHeight,width,height].every(n=>Number.isFinite(n)&&n>0))return 0;
  return Math.min(1,availableWidth/width,availableHeight/height);
}
