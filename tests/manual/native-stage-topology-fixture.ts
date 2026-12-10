// Diagnostic fixture only: identical factories, options, quadrants and relay
// in both modes. Not a substitute for the complete hosted stage lifecycle.
import {createChatFeed,createEmoteWall} from '../../src/views';
import {applyLiveEvent,connectLiveSource,type LiveConsumer} from '../../src/live-client';
import {createStageRelay} from '../../src/stage-relay';
import type {OverlayLiveEvent} from '../../src/live';
type View='wall'|'chat';
type Mount={receive:(event:OverlayLiveEvent)=>void;dispose:()=>void};
type FixtureWindow=Window&{mountProbeLayer?:(view:View)=>Mount};
function mount(view:View):Mount{
 const root=document.createElement('main');
 root.className='probe-'+view;
 root.dataset.probeView=view;
 root.dataset.stageRelay='shared';
 root.style.cssText='position:absolute;width:640px;height:360px;overflow:hidden;pointer-events:none;top:0;left:0';
 if(window===window.top&&view==='chat')root.style.left='640px';
 document.body.append(root);
 const consumer:LiveConsumer&{dispose():void}=view==='chat'
  ?createChatFeed(root,{maxActive:50,ttlMs:6000,fontSize:18,emoteSize:48,nameplateStyle:'floating',messageBackground:'name-paint',messageOutline:2,letterEnter:'typewriter',letterEnterMs:320})
  :createEmoteWall(root,{maxActive:100,ttlMs:6000,size:32,motion:'collide'});
 return {receive:event=>applyLiveEvent(consumer,event),dispose(){consumer.dispose();root.remove();}};
}
(window as FixtureWindow).mountProbeLayer=mount;
async function start(){
 if(window!==window.top)return;
 const mode=new URLSearchParams(location.search).get('topology');
 const views:View[]=['wall','chat'];
 const mounts:Mount[]=[];
 for(const [i,view] of views.entries()){
  if(mode==='flat')mounts.push(mount(view));
  else{
   const frame=document.createElement('iframe');
   frame.dataset.view=view;frame.style.cssText='position:absolute;top:0;width:640px;height:360px;border:0;left:'+i*640+'px';
   frame.src='/topology-fixture.html?child='+view;
   await new Promise<void>((ok,fail)=>{frame.onload=()=>ok();frame.onerror=()=>fail(Error('Fixture frame load failed'));document.body.append(frame);});
   const factory=(frame.contentWindow as FixtureWindow).mountProbeLayer;
   if(!factory)throw Error('Fixture layer factory unavailable');
   mounts.push(factory(view));
  }
 }
 const relay=createStageRelay(receive=>connectLiveSource(value=>receive({type:'event',value}),value=>receive({type:'status',value}),value=>receive({type:'signal',value})));
 const handles=mounts.map(m=>relay.subscribe(packet=>{if(packet.type==='event')m.receive(structuredClone(packet.value));}));
 window.addEventListener('pagehide',()=>{for(const h of handles)h.dispose();relay.dispose();for(const m of mounts)m.dispose();},{once:true});
}
void start().catch(error=>setTimeout(()=>{throw error;}));
