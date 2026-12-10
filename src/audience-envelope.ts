/** A transient native observation, not a chat message or an action cue. */
export interface AudienceEnvelope {
 version:number;scope:string;session:string;level:number;participants:number;timestamp:number;
}
export const AUDIENCE_MAX_AGE_MS=750;
export function validateAudienceEnvelope(raw:unknown,scope:string,now=Date.now()):AudienceEnvelope|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const v=raw as Partial<AudienceEnvelope>;
 if(v.version!==1||v.scope!==scope||! /^(twitch|kick):[a-z0-9_-]{1,100}$/.test(scope)||
    typeof v.session!=='string'||! /^[1-9][0-9]{0,19}$/.test(v.session)||
    typeof v.level!=='number'||!Number.isFinite(v.level)||v.level<0||v.level>1||
    typeof v.participants!=='number'||!Number.isInteger(v.participants)||v.participants<0||v.participants>256||
    typeof v.timestamp!=='number'||!Number.isSafeInteger(v.timestamp)||v.timestamp<=0||
    v.timestamp>now||now-v.timestamp>=AUDIENCE_MAX_AGE_MS)return null;
 return {version:1,scope,session:v.session,level:v.level,participants:v.participants,timestamp:v.timestamp};
}
export function parseAudienceEnvelope(data:string,scope:string,now=Date.now()){
 if(data.length>1024)return null;
 try{return validateAudienceEnvelope(JSON.parse(data),scope,now);}catch{return null;}
}
/** Single active Timeline session, one expiry timer, no new render loop.
 * Existing wall artwork owns the actual alpha-aware filter chain. */
export function createAudienceGlow(root:HTMLElement){
 let current:AudienceEnvelope|null=null,timer:ReturnType<typeof setTimeout>|undefined,disposed=false;
 const clear=()=>{
  if(timer!==undefined)clearTimeout(timer);timer=undefined;current=null;
  root.style.removeProperty('--wall-audience-filter');
 };
 return {
  receive(value:AudienceEnvelope){
   if(disposed||!value||typeof value.scope!=='string')return false;
   const now=Date.now(),frame=validateAudienceEnvelope(value,value.scope,now);
   if(!frame||(current&&frame.timestamp<=current.timestamp))return false;
   clear();current=frame;
   if(frame.level>0){
    const radius=(2+5*frame.level).toFixed(2),alpha=(.45*frame.level).toFixed(3);
    root.style.setProperty('--wall-audience-filter',`drop-shadow(0 0 ${radius}px rgba(72, 184, 255, ${alpha}))`);
   }
   timer=setTimeout(clear,frame.timestamp+AUDIENCE_MAX_AGE_MS-now);
   return true;
  },
  reset(){clear();},
  remove(scope:string){if(current?.scope===scope)clear();},
  dispose(){disposed=true;clear();},
 };
}
