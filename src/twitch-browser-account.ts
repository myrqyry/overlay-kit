import {fingerprintBrowserYouTubeKey} from './youtube-browser-key';
export const TWITCH_ACCOUNT_STORAGE='overlay-kit-twitch-account-v1';
const PENDING='overlay-kit-twitch-pending-v1',ATTEMPT='overlay-kit-twitch-attempt-v1',CHANGE='overlay-kit-twitch-account-change';
export const TWITCH_REVOCATION_CHANNEL='overlay-kit-twitch-revoke-v1';
const scopes=['user:read:chat','moderator:read:followers','channel:read:redemptions','channel:read:hype_train','channel:read:polls','channel:read:predictions','channel:read:goals','channel:read:charity','bits:read','moderator:read:shoutouts','channel:read:ads','channel:read:subscriptions','moderator:read:chat_messages'];
const validToken=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,512}$/.test(v);
export type BrowserTwitchGrant={clientId:string;accessToken:string;channel:string;userId:string;expiresAt:number};
type Config={clientId:string;redirectUri:string};
const notify=()=>window.dispatchEvent(new Event(CHANGE));
function broadcastRevoke(token:string){
 if(typeof BroadcastChannel==='undefined')return;
 void fingerprintBrowserYouTubeKey(token).then(fingerprint=>{const channel=new BroadcastChannel(TWITCH_REVOCATION_CHANNEL);try{channel.postMessage({type:'revoke',fingerprint});}finally{channel.close();}}).catch(()=>{});
}
export function createBrowserTwitchAccount(config:Config,{fetcher=fetch,random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('')}={}){
 const stored=():BrowserTwitchGrant|undefined=>{
  try{const v=JSON.parse(localStorage.getItem(TWITCH_ACCOUNT_STORAGE)??'null');
   if(v?.clientId===config.clientId&&validToken(v.accessToken)&&/^[a-z0-9_]{1,25}$/.test(v.channel)&&typeof v.userId==='string'&&Number.isSafeInteger(v.expiresAt))return v;
  }catch{}return;
 };
 const read=()=>{const v=stored();return v&&v.expiresAt>Date.now()?v:undefined;};
 const forget=(expected?:string)=>{
  const old=stored();if(expected&&old?.accessToken!==expected)return undefined;
  localStorage.removeItem(ATTEMPT);sessionStorage.removeItem(PENDING);
  localStorage.removeItem(TWITCH_ACCOUNT_STORAGE);if(old)broadcastRevoke(old.accessToken);notify();return old;
 };
 const revoke=async(old:BrowserTwitchGrant)=>{
  try{const response=await fetcher('https://id.twitch.tv/oauth2/revoke',{method:'POST',body:new URLSearchParams({client_id:old.clientId,token:old.accessToken}),credentials:'omit',redirect:'error',signal:AbortSignal.timeout(5000)});return response.ok;}catch{return false;}
 };
 return {
  read,
  forChannel(channel:string){const v=read();return v?.channel===channel.trim().toLowerCase()?v:undefined;},
  begin(){
   if(!/^[A-Za-z0-9_-]{1,128}$/.test(config.clientId))throw Error('Twitch app is not configured');
   if(read())throw Error('Sign out before authorizing again');
   if(stored())forget();
   const state=random();localStorage.setItem(ATTEMPT,state);sessionStorage.setItem(PENDING,JSON.stringify({state,expires:Date.now()+300000}));
   const url=new URL('https://id.twitch.tv/oauth2/authorize');
   url.search=new URLSearchParams({client_id:config.clientId,redirect_uri:config.redirectUri,response_type:'token',scope:scopes.join(' '),state}).toString();return url.href;
  },
  async complete(fragment:string){
   let pending:{state:string;expires:number}|null=null;
   try{pending=JSON.parse(sessionStorage.getItem(PENDING)??'null');sessionStorage.removeItem(PENDING);
    const p=new URLSearchParams(fragment.replace(/^#/,''));
    if(!pending||pending.expires<=Date.now()||p.getAll('state').length!==1||p.get('state')!==pending.state||localStorage.getItem(ATTEMPT)!==pending.state||p.getAll('access_token').length!==1||p.get('token_type')?.toLowerCase()!=='bearer'||p.has('error'))return false;
    const token=p.get('access_token');if(!validToken(token))return false;
    const at=Date.now(),response=await fetcher('https://id.twitch.tv/oauth2/validate',{headers:{Authorization:'OAuth '+token},credentials:'omit',redirect:'error',signal:AbortSignal.timeout(5000)});
    if(!response.ok)return false;
    const v=await response.json();
    if(v.client_id!==config.clientId||typeof v.login!=='string'||!/^[a-z0-9_]{1,25}$/.test(v.login)||typeof v.user_id!=='string'||!v.user_id||!Array.isArray(v.scopes)||!v.scopes.includes('user:read:chat')||!Number.isSafeInteger(v.expires_in)||v.expires_in<=0||v.expires_in>31536000||at+v.expires_in*1000<=Date.now()||localStorage.getItem(ATTEMPT)!==pending.state)return false;
    localStorage.setItem(TWITCH_ACCOUNT_STORAGE,JSON.stringify({clientId:config.clientId,accessToken:token,channel:v.login,userId:v.user_id,expiresAt:at+v.expires_in*1000}));
    notify();return true;
   }catch{return false;}
   finally{try{if(pending&&localStorage.getItem(ATTEMPT)===pending.state)localStorage.removeItem(ATTEMPT);}catch{}}
  },
  async signOut(){const old=forget();return old?revoke(old):true;},
  invalidate(token:string){try{forget(token);}catch{/* Storage failure must not restart the revoked connection. */}},
 };
}
export function browserTwitchAccount(){
 const clientId=import.meta.env.VITE_TWITCH_PUBLIC_CLIENT_ID?.trim();
 if(import.meta.env.VITE_OVERLAY_BROWSER_ONLY!=='1'||import.meta.env.VITE_OVERLAY_PORTABLE==='1'||!clientId||! /^[A-Za-z0-9_-]{1,128}$/.test(clientId)||!(location.protocol==='https:'||location.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)))return undefined;
 return createBrowserTwitchAccount({clientId,redirectUri:new URL('twitch-setup.html',location.href).href});
}
export function watchBrowserTwitchAccount(callback:()=>void){
 const storage=(event:StorageEvent)=>{if(event.key===TWITCH_ACCOUNT_STORAGE||event.key===null)callback();};
 window.addEventListener('storage',storage);window.addEventListener(CHANGE,callback);
 return ()=>{window.removeEventListener('storage',storage);window.removeEventListener(CHANGE,callback);};
}
