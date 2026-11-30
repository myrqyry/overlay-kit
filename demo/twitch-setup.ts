import {browserTwitchAccount,watchBrowserTwitchAccount} from '../src/twitch-browser-account';
const fragment=location.hash,hasCallback=!!fragment||new URLSearchParams(location.search).has('error');
// Strip authorization responses before doing network work or navigating.
if(hasCallback)history.replaceState(null,'',location.pathname);
const account=browserTwitchAccount();
const status=document.getElementById('twitch-status')!,button=document.getElementById('twitch-action') as HTMLButtonElement;
const render=(message?:string)=>{
 const grant=account?.read();
 status.textContent=message??(grant?'Authorized as '+grant.channel+'. Live events are confirmed only after connecting.':'Not signed in. Broadcaster authorization includes read-only events and pinned messages.');
 button.hidden=!account;button.textContent=grant?'Sign out':'Sign in with Twitch';
};
if(!account){render('Browser authorization is not configured for this build. Anonymous chat remains available.');}
else{
 render();
 const stop=watchBrowserTwitchAccount(()=>render());window.addEventListener('pagehide',stop,{once:true});
 button.addEventListener('click',async()=>{
  button.disabled=true;
  try{if(account.read()){const remote=await account.signOut();render(remote?'Signed out.':'Local sign-out complete. Remove access in Twitch Connections if remote revocation failed.');}
   else location.assign(account.begin());
  }catch{render('Could not complete account request.');}finally{button.disabled=false;}
 });
 if(hasCallback){button.disabled=true;void account.complete(fragment).then(ok=>render(ok?'Authorized. Return to your normal overlay URL.':'Authorization did not complete. Sign in again.')).finally(()=>button.disabled=false);}
}
