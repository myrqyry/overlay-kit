import type {ViewerSource} from './channel-choice';
import type {SharedPacket} from './shared-browser-transport';
export type PortableStageOpen=(source:ViewerSource,receive:(packet:SharedPacket)=>void)=>{dispose():void};
export interface PortableStageTransport {open(child:Window,source:ViewerSource,receive:(packet:SharedPacket)=>void):{dispose():void}|undefined}
export function parentPortableStageTransport():PortableStageOpen|undefined{
 try{
  if(location.href!=='about:srcdoc'||window.parent===window)return;
  const parent=window.parent as Window&{overlayKitPortableStageTransport?:PortableStageTransport};
  if(!parent.document.getElementById('portable-stage'))return;
  const owner=parent.overlayKitPortableStageTransport;if(!owner)return;
  return (source,receive)=>{const handle=owner.open(window,source,packet=>receive(structuredClone(packet)));if(!handle)throw Error('Portable stage source unavailable');return handle;};
 }catch{return undefined;}
}
