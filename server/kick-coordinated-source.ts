/** Server-only bridge between a host-owned authenticated receiver and an
 * existing native source. No credentials or control routes are exposed. */
import {createKickTransportArbiter,type KickTransportBinding,type KickTransportArbiter,type KickOfficialEventType,type ChatEvent} from '@myrqyry/chatbus';
import type {LiveSource} from '../src/shared/live-hub';
export function createKickCoordinatedSource(base:LiveSource,bindings:readonly KickTransportBinding[]){
 const configs=new Map<string,KickTransportBinding>();
 const coverage=new Map<string,readonly KickOfficialEventType[]>();
 for(const binding of bindings){
  const channel=binding.channelName.trim().toLowerCase();
  if(configs.has(channel)||[...configs.values()].some(b=>b.broadcasterId===binding.broadcasterId||b.nativeChannelId===binding.nativeChannelId))throw Error('Conflicting Kick transport bindings');
  createKickTransportArbiter(binding); // validate before accepting host configuration
  configs.set(channel,{...binding,channelName:channel});
 }
 const active=new Map<string,{arbiter?:KickTransportArbiter;connected:boolean;emit:(event:ChatEvent)=>void}>();
 let accountChannel:string|undefined;
 const makeArbiter=(channel:string,connected:boolean)=>{
  const binding=configs.get(channel);if(!binding)return undefined;
  const arbiter=createKickTransportArbiter(binding);
  arbiter.setNativeConnected(connected);
  arbiter.setOfficialCoverage(coverage.get(channel)??[]);
  return arbiter;
 };
 const source:LiveSource={
  connect(input){
   const channel=input.channel.toLowerCase();
   if(input.platform!=='kick')return base.connect(input);
   if(active.has(channel))throw Error('Kick coordinated source already connected');
   const entry={arbiter:makeArbiter(channel,false),connected:false,emit:input.onEvent};
   active.set(channel,entry);
   const valid=()=>active.get(channel)===entry;
   let connection:ReturnType<LiveSource['connect']>;
   try{
    connection=base.connect({...input,
     onEvent:event=>{if(!valid())return;const accepted=entry.arbiter?entry.arbiter.accept('native',event):event;if(accepted)input.onEvent(accepted);},
     onStateChange:state=>{if(!valid())return;entry.connected=state==='connected';entry.arbiter?.setNativeConnected(entry.connected);input.onStateChange?.(state);},
     onError:error=>{if(valid())input.onError?.(error);},
     onEventSubHealth:health=>{if(valid())input.onEventSubHealth?.(health);},
    });
   }catch(error){active.delete(channel);throw error;}
   return {close(){if(valid()){active.delete(channel);connection.close();}}};
  },
  emotes:(channel,platform)=>base.emotes(channel,platform),
 };
 return {
  source,
  // Called only from the host's verified webhook receiver, not an HTTP UI route.
  receiveOfficial(event:ChatEvent):boolean{
   if(event.platform!=='kick'||!event.channelName)return false;
   const entry=active.get(event.channelName.toLowerCase());
   if(!entry?.arbiter)return false;
   const accepted=entry.arbiter.accept('official',event);
   if(!accepted)return false;
   entry.emit(accepted);return true;
  },
  setAccountBinding(binding:KickTransportBinding|undefined){
   const next=binding?.channelName.trim().toLowerCase();
   if(binding){
    createKickTransportArbiter(binding);
    for(const [key,value] of configs){
     if(key!==accountChannel&&(key===next||value.broadcasterId===binding.broadcasterId||value.nativeChannelId===binding.nativeChannelId))throw Error('Conflicting Kick account binding');
    }
    const existing=next?configs.get(next):undefined;
    if(accountChannel===next&&existing?.broadcasterId===binding.broadcasterId&&existing?.nativeChannelId===binding.nativeChannelId)return;
   }
   if(accountChannel){configs.delete(accountChannel);coverage.delete(accountChannel);const previous=active.get(accountChannel);if(previous)previous.arbiter=undefined;}
   accountChannel=next;
   if(binding&&next){configs.set(next,{...binding,channelName:next});const entry=active.get(next);if(entry)entry.arbiter=makeArbiter(next,entry.connected);}
  },
  setOfficialCoverage(channel:string,types:readonly KickOfficialEventType[]){
   const key=channel.toLowerCase();if(!configs.has(key))throw Error('Unknown Kick transport binding');
   coverage.set(key,[...types]);active.get(key)?.arbiter?.setOfficialCoverage(types);
  }
 };
}
