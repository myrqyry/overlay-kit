import type {SocialSignalV1} from '@myrqyry/chatbus';
const clean=(v:unknown,n:number)=>typeof v==='string'?v.trim().slice(0,n):'';
/** Last provider-reported status, not a guarantee of continuous delivery. */
export function createStreamState(){
 const entries=new Map<string,SocialSignalV1>();
 return {
  receive(s:SocialSignalV1){
   const live=s?.stream?.live,time=s?.event?.occurredAtMs,channel=clean(s?.source?.channelName,64).toLowerCase();
   if(s?.schemaVersion!==1||s.producer!=='chatbus'||!['kick','twitch'].includes(s.source?.platform)||!channel||!Number.isSafeInteger(time)||time<0||typeof live!=='boolean'||s.event.type!==(live?'stream-online':'stream-offline'))return false;
   const key=s.source.platform+':'+channel,old=entries.get(key),id=clean(s.stream?.id,128);
   if(old&&(time<old.event.occurredAtMs||(!live&&old.stream?.live&&id&&old.stream.id&&id!==old.stream.id)))return false;
   const title=live?clean(s.stream?.title,200):'';
   entries.delete(key);entries.set(key,{schemaVersion:1,producer:'chatbus',source:{...s.source,channelName:channel},event:{...s.event},stream:{live,...(id?{id}:{}),...(title?{title}:{}),...(Number.isSafeInteger(s.stream?.startedAtMs)?{startedAtMs:s.stream!.startedAtMs}:{}),...(Number.isSafeInteger(s.stream?.endedAtMs)?{endedAtMs:s.stream!.endedAtMs}:{})}});
   while(entries.size>8)entries.delete(entries.keys().next().value!);
   return true;
  },
  snapshot:()=>[...entries.entries()],
  retainSources(sources:ReadonlySet<string>){for(const key of entries.keys())if(!sources.has(key))entries.delete(key);},
  removeSource(key:string){entries.delete(key);},
  clear(){entries.clear();}
 };
}
