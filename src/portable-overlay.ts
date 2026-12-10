import {readOptions,writeOptions,type OverlayEditorView} from './options';
import {readChatterinoEndpoint} from './chatterino-source';
import type {ChatProviderPreference} from './native-source-discovery';
import {normalizeViewerChannel,withViewerSources,type ViewerSource} from './channel-choice';

export function createPortableQuery(view:OverlayEditorView,search:string,sources:readonly ViewerSource[],pairing?:{provider:ChatProviderPreference;grants:readonly {channel:string;endpoint:string}[]}):string{
 for(const source of sources){
  if(source.platform!=='twitch'&&source.platform!=='kick'&&!pairing?.grants.some(grant=>grant.channel===source.platform+':'+normalizeViewerChannel(source.channel,source.platform)))throw Error('Pair the native '+source.platform+' channel before downloading local HTML.');
  if(!normalizeViewerChannel(source.channel,source.platform))throw Error('Invalid '+source.platform+' channel');
 }
 const params=new URLSearchParams(withViewerSources('?'+writeOptions(readOptions(search,view),view),sources).slice(1));
 if(pairing){
  const selected=new Set(sources.map(source=>source.platform+':'+normalizeViewerChannel(source.channel,source.platform)));
  const seen=new Set<string>();
  for(const grant of pairing.grants){
   if(!selected.has(grant.channel)||seen.has(grant.channel))throw Error('Invalid local pairing channel scope');
   const endpoint=readChatterinoEndpoint('#chatterino='+encodeURIComponent(grant.endpoint));
   if(!endpoint||pairing.provider==='chatbus')throw Error('Invalid local pairing endpoint');
   params.append('nativeLocal',JSON.stringify({channel:grant.channel,endpoint}));seen.add(grant.channel);
  }
  if(pairing.provider==='chatterino'&&seen.size!==selected.size)throw Error('Pair all selected channels for Chatterino-only HTML');
  if(pairing.provider!=='auto')params.set('chatProvider',pairing.provider);
 }
 return params.toString();
}
const escapeAttribute=(s:string)=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function renderPortableOverlay(template:string,view:OverlayEditorView,query:string):string{
 if(!['wall','chat','avatars','events'].includes(view))throw Error('Invalid overlay view');
 const marker='data-view="__OVERLAY_VIEW__" data-portable-query="__OVERLAY_QUERY__"';
 if(template.split(marker).length!==2)throw Error('Invalid portable overlay template');
 return template.replace(marker,()=> 'data-view="'+view+'" data-portable-query="'+escapeAttribute(query)+'"');
}
