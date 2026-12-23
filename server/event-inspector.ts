import type {SocialSignalV1} from '@myrqyry/chatbus';
import type {LiveHubStatus} from '../src/shared/live-hub';
import {normalizeLiveChannel} from '../src/live-platform';

type Delivery={queued:number;filtered:number;failed:number};
type Row=Delivery&{sequence:number;atMs:number;kind:string;platform:string;channel:string|null;origin:string};
const CAP=100;
const safe=(value:unknown,limit:number)=>typeof value==='string'&&value.length<=limit&&/^[a-zA-Z0-9_.-]+$/.test(value)?value:null;
/** Metadata-only local diagnostic ring. No raw event, actor, ID, message, or error text retained. */
export function createEventInspector(clock=Date.now){
 const rows:Row[]=[];let sequence=0;
 return {
  observe(signal:SocialSignalV1,delivery:Delivery){
   const platform=signal.source.platform;
   if(platform!=='twitch'&&platform!=='kick'&&platform!=='youtube'&&platform!=='tiktok')return;
   const kind=safe(signal.event.type,64)??'unknown';
   const origin=signal.source.origin;
   const row:Row={sequence:++sequence,atMs:clock(),kind,platform,channel:normalizeLiveChannel(signal.source.channelName,platform),
    origin:origin==='live'||origin==='replay'||origin==='test'?origin:'unspecified',...delivery};
   rows[(sequence-1)%CAP]=row;
  },
  snapshot(sources:readonly LiveHubStatus[],clients:number){
   const recent=Array.from({length:Math.min(sequence,CAP)},(_,i)=>({...rows[(sequence-1-i)%CAP]}));
   return {version:1,clients,totalObserved:sequence,recent,sources:sources.slice(0,64).map(s=>({
    platform:s.platform,channel:s.channel,state:s.state,emotes:s.emotes,badges:s.badges,hasError:Boolean(s.error),
    ...(s.eventSub?{eventSub:{reason:s.eventSub.reason,active:s.eventSub.active.slice(0,128).filter(t=>safe(t,100)!==null)}}:{})
   }))};
  }
 };
}
