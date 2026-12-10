import type {ChannelLike} from './bridge';
import type {CueView} from './choreography';
type Peer={name:string;channel:ChannelLike};
/** Stage-owned channel adapter: existing choreography validation, timing
 * and follower policies remain authoritative. No global broadcast or replay. */
export function createStageCueHub(){
 const peers=new Map<CueView,Peer>();
 let disposed=false;
 function deliver(view:CueView,peer:Peer,value:unknown,author?:Peer){
  queueMicrotask(()=>{
   if(disposed||peers.get(view)!==peer||(author&&peers.get('wall')!==author))return;
   try{peer.channel.onmessage?.({data:structuredClone(value)} as MessageEvent);}catch(error){console.warn('Stage cue delivery failed',error);}
  });
 }
 function remove(view:CueView){
  const peer=peers.get(view);if(!peer)return;
  peers.delete(view);peer.channel.onmessage=null;
  if(view==='wall')for(const [target,other] of peers)if(other.name===peer.name)deliver(target,other,{type:'stage-cue-reset'});
 }
 return {
  open(view:CueView,name:string):ChannelLike{
   if(disposed)throw Error('Stage cue hub disposed');
   if(!name.startsWith('overlay-kit-cue-v1:')||name.length>256)throw Error('Invalid cue channel');
   remove(view);
   const channel:ChannelLike={onmessage:null,
    postMessage(value){
     if(disposed||view!=='wall'||peers.get(view)!==peer)return;
     const packet=structuredClone(value);
     for(const [target,other] of peers)if(target!=='wall'&&other.name===name)deliver(target,other,packet,peer);
    },
    close(){if(peers.get(view)===peer)remove(view);}
   };
   const peer={name,channel};peers.set(view,peer);return channel;
  },
  remove,
  dispose(){disposed=true;for(const peer of peers.values())peer.channel.onmessage=null;peers.clear();},
 };
}
export interface StageCueOwner {open(child:Window,name:string):ChannelLike|undefined}
type CueWindow=Window&{overlayKitStageCues?:StageCueOwner};
export function parentStageCueConstructor(search=location.search,portable=false): (new(name:string)=>ChannelLike)|undefined{
 if(window.parent===window||new URLSearchParams(search).get('stageCues')!=='1')return;
 try{
  const parent=window.parent as CueWindow;
  // srcdoc can inherit a file origin without exposing it via location.origin.
  // Access to the parent document is the browser's same-origin check.
  if(portable){if(location.href!=='about:srcdoc'||!parent.document.getElementById('portable-stage'))return;}
  else if(parent.location.origin!==location.origin||!parent.location.pathname.endsWith('/stage.html'))return;
  const owner=parent.overlayKitStageCues;if(!owner)return;
  return class {
   constructor(name:string){const channel=owner!.open(window,name);if(!channel)throw Error('Stage cue owner unavailable');return channel;}
  } as unknown as new(name:string)=>ChannelLike;
 }catch{return undefined;}
}
