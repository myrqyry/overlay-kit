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

/** Temporary shared 16:9 coordinates, separate from each saved source canvas. */
export function compositePreviewCanvas(backdrop:unknown):PreviewCanvas{
  return normalizePreviewCanvas({mode:'fixed',width:1280,height:720,backdrop});
}
interface LocalBackdropOptions {
  create?:(file:Blob)=>string;
  revoke?:(url:string)=>void;
  decode?:(url:string)=>Promise<{width:number;height:number}>;
  onChange:(url:string|null)=>void;
}
/** An editor-session-only object URL owner. Never serialize or upload a file. */
export function createLocalBackdrop(options:LocalBackdropOptions){
  const create=options.create??(file=>URL.createObjectURL(file));
  const revoke=options.revoke??(url=>URL.revokeObjectURL(url));
  const decode=options.decode??(async url=>{
    const img=new Image();img.src=url;
    try{await img.decode();return {width:img.naturalWidth,height:img.naturalHeight};}
    finally{img.removeAttribute('src');}
  });
  let current:string|null=null,pending:string|null=null,revision=0,disposed=false;
  const cancelPending=()=>{revision++;if(pending){revoke(pending);pending=null;}};
  const clear=()=>{
    cancelPending();if(current){revoke(current);current=null;options.onChange(null);}
  };
  return {
    async select(file:File){
      if(disposed||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size<=0||file.size>16*1024*1024)return false;
      cancelPending();const token=revision;
      let url:string;
      try{url=create(file);}catch{return false;}
      pending=url;
      try{
        const {width,height}=await decode(url);
        if(disposed||token!==revision)return false;
        if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0||width*height>16777216)throw Error('Invalid image dimensions');
        pending=null;
        const previous=current;current=url;options.onChange(url);
        if(previous)revoke(previous);
        return true;
      }catch{
        if(token===revision&&pending===url){revoke(url);pending=null;}
        return false;
      }
    },
    clear,
    dispose(){if(disposed)return;disposed=true;clear();},
  };
}
