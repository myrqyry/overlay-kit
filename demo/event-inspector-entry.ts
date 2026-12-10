import type {createEventInspector} from '../server/event-inspector';
import './event-inspector.css';
type Snapshot=ReturnType<ReturnType<typeof createEventInspector>['snapshot']>;
const byId=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
const state=byId('state'),clients=byId('clients'),count=byId('count'),sources=byId('sources'),rows=byId('rows'),empty=byId('empty');
const filter=byId<HTMLInputElement>('filter'),pause=byId<HTMLButtonElement>('pause');
let latest:Snapshot|null=null,paused=false,closed=false,controller:AbortController|undefined;
let timer:ReturnType<typeof setTimeout>|undefined;
const el=(tag:string,value:string)=>{const node=document.createElement(tag);node.textContent=value;return node;};
function render(){
 if(!latest){clients.textContent=count.textContent='—';sources.replaceChildren();rows.replaceChildren();empty.hidden=false;empty.textContent='No current diagnostic snapshot.';return;}
 clients.textContent=String(latest.clients);count.textContent=String(latest.totalObserved);
 sources.replaceChildren(...latest.sources.map(source=>{
  const card=el('article','');card.className='source';
  card.append(el('strong',(source.platform??'Unknown')+' / '+(source.channel??'No channel')),el('span',source.state+(source.hasError?' · reported error':'')+' · emotes '+source.emotes+' · badges '+source.badges));
  card.append(el('small',source.eventSub?'EventSub '+source.eventSub.reason+' · '+(source.eventSub.active.join(', ')||'No confirmed types'):'Subscription evidence not reported'));
  return card;
 }));
 if(!latest.sources.length)sources.append(el('p','No connected sources configured.'));
 const query=filter.value.trim().toLowerCase();
 const selected=latest.recent.filter(r=>[r.kind,r.platform,r.channel,r.origin].join(' ').toLowerCase().includes(query));
 rows.replaceChildren(...selected.map(r=>{
  const row=el('tr','');
  for(const value of [new Date(r.atMs).toLocaleTimeString(),r.platform+'/'+(r.channel??'unknown'),r.kind,r.origin,String(r.queued),String(r.filtered),String(r.failed)])row.append(el('td',value));
  return row;
 }));
 empty.hidden=selected.length>0;empty.textContent=query?'No matching signals.':'No normalized signals observed yet.';
}
async function poll(){
 if(closed||paused||controller)return;
 controller=new AbortController();const current=controller;
 const timeout=setTimeout(()=>current.abort(),5000);
 try{
  const response=await fetch('/api/live/inspector',{signal:current.signal,cache:'no-store'});
  if(closed||paused)return;
  if(!response.ok){latest=null;state.textContent=response.status===404?'Disabled':'Unavailable';render();return;}
  const data=await response.json() as Snapshot;
  if(closed||paused)return;
  if(data.version!==1||!Array.isArray(data.recent)||!Array.isArray(data.sources))throw Error('Invalid report');
  latest=data;state.textContent='Observing';render();
 }catch{if(!closed&&!paused){latest=null;state.textContent='Unavailable';render();}}
 finally{clearTimeout(timeout);controller=undefined;if(!closed&&!paused)timer=setTimeout(()=>{timer=undefined;void poll();},1000);}
}
filter.addEventListener('input',render);
pause.addEventListener('click',()=>{
 paused=!paused;pause.setAttribute('aria-pressed',String(paused));pause.textContent=paused?'Resume display':'Pause display';
 if(paused){clearTimeout(timer);timer=undefined;controller?.abort();state.textContent='Paused';}
 else{state.textContent='Connecting…';if(!controller)void poll();}
});
window.addEventListener('pagehide',()=>{closed=true;clearTimeout(timer);controller?.abort();},{once:true});
void poll();
