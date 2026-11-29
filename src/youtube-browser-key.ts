/** This is a browser-visible, website-restricted API identifier, NOT a
 * confidential OAuth secret. Persist only on explicit user action. */
export const YOUTUBE_SHARING_STORAGE='myrqyry-overlay-kit-youtube-share-v1';
export const YOUTUBE_KEY_STORAGE='myrqyry-overlay-kit-youtube-restricted-key-v1';
export const YOUTUBE_KEY_REVOCATION_CHANNEL='overlay-kit-youtube-key-revocation-v1';
const CHANGE='overlay-kit-youtube-key-changed';
export function normalizeBrowserYouTubeApiKey(value:unknown):string|undefined{
 const key=typeof value==='string'?value.trim():'';
 return /^AIza[A-Za-z0-9_-]{30,100}$/.test(key)?key:undefined;
}
/** A digest identifies a key for revocation only; never broadcast the key itself. */
export async function fingerprintBrowserYouTubeKey(key:string):Promise<string>{
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
 return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
}
function notifyRevocation(key:string|undefined){
 if(!key||typeof BroadcastChannel==='undefined')return;
 void fingerprintBrowserYouTubeKey(key).then(fingerprint=>{
  // A rapid re-save of the same key is not a revocation.
  if(readBrowserYouTubeApiKey()===key)return;
  const channel=new BroadcastChannel(YOUTUBE_KEY_REVOCATION_CHANNEL);
  try{channel.postMessage({type:'revoke',fingerprint});}finally{channel.close();}
 }).catch(()=>{/* Active pages still dispose on storage change; leases bound abandoned sessions. */});
}
export function readBrowserYouTubeApiKey():string|undefined{
 try{return normalizeBrowserYouTubeApiKey(localStorage.getItem(YOUTUBE_KEY_STORAGE));}catch{return;}
}
export function saveBrowserYouTubeApiKey(value:string):void{
 const key=normalizeBrowserYouTubeApiKey(value);
 if(!key)throw Error('Enter a valid Google API key (starts with AIza).');
 const previous=readBrowserYouTubeApiKey();
 if(previous===key)return;
 localStorage.setItem(YOUTUBE_KEY_STORAGE,key);
 notifyRevocation(previous);
 window.dispatchEvent(new Event(CHANGE));
}
export function forgetBrowserYouTubeApiKey():void{
 const previous=readBrowserYouTubeApiKey();
 localStorage.removeItem(YOUTUBE_KEY_STORAGE);
 notifyRevocation(previous);
 window.dispatchEvent(new Event(CHANGE));
}
/** Explicit experimental preference, shared within this browser profile only. */
export function readBrowserYouTubeSharing():boolean{
 try{return localStorage.getItem(YOUTUBE_SHARING_STORAGE)==='1';}catch{return false;}
}
export function saveBrowserYouTubeSharing(enabled:boolean):void{
 if(readBrowserYouTubeSharing()===enabled)return;
 if(enabled)localStorage.setItem(YOUTUBE_SHARING_STORAGE,'1');
 else localStorage.removeItem(YOUTUBE_SHARING_STORAGE);
 window.dispatchEvent(new Event(CHANGE));
}
/** Watch the key and the independent sharing preference; both affect routing. */
export function watchBrowserYouTubeKey(callback:()=>void):()=>void{
 const storage=(event:StorageEvent)=>{if(event.key===YOUTUBE_KEY_STORAGE||event.key===YOUTUBE_SHARING_STORAGE||event.key===null)callback();};
 window.addEventListener(CHANGE,callback);window.addEventListener('storage',storage);
 return ()=>{window.removeEventListener(CHANGE,callback);window.removeEventListener('storage',storage);};
}
