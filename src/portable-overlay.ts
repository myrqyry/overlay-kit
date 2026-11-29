import {readOptions,writeOptions,type OverlayEditorView} from './options';
import {normalizeViewerChannel,withViewerSources,type ViewerSource} from './channel-choice';

export function createPortableQuery(view:OverlayEditorView,search:string,sources:readonly ViewerSource[]):string{
 for(const source of sources){
  if(source.platform!=='twitch'&&source.platform!=='kick')throw Error('Local HTML does not yet support '+source.platform+'; use the browser-source link instead.');
  if(!normalizeViewerChannel(source.channel,source.platform))throw Error('Invalid '+source.platform+' channel');
 }
 return withViewerSources('?'+writeOptions(readOptions(search,view),view),sources).slice(1);
}
const escapeAttribute=(s:string)=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function renderPortableOverlay(template:string,view:OverlayEditorView,query:string):string{
 if(!['wall','chat','avatars','events'].includes(view))throw Error('Invalid overlay view');
 const marker='data-view="__OVERLAY_VIEW__" data-portable-query="__OVERLAY_QUERY__"';
 if(template.split(marker).length!==2)throw Error('Invalid portable overlay template');
 return template.replace(marker,()=> 'data-view="'+view+'" data-portable-query="'+escapeAttribute(query)+'"');
}
