import {normalizeSystemMedia,type SystemMediaPlayer} from './system-media-contract';

export function choosePlayer(players:readonly SystemMediaPlayer[],selection='auto',previous?:string):SystemMediaPlayer|null{
 const active=players.filter(p=>p.status!=='Stopped'&&p.title.trim());
 if(selection!=='auto')return active.find(p=>p.id===selection)??null;
 const playing=active.filter(p=>p.status==='Playing');
 const choices=playing.length?playing:active;
 return choices.find(p=>p.id===previous)??choices[0]??null;
}
const formatTime=(ms:number)=>{const seconds=Math.floor(ms/1000);return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');};
export interface NowPlayingOptions {
 selection?:string;
 showPaused?:boolean;
 intervalMs?:number;
 load?:(signal:AbortSignal)=>Promise<unknown>;
 onPlayers?:(players:readonly SystemMediaPlayer[]|null)=>void;
}
export function mountNowPlaying(root:HTMLElement,options:NowPlayingOptions={}){
 const make=(tag:string,cls:string,parent:HTMLElement)=>{const element=root.ownerDocument.createElement(tag);element.className=cls;parent.append(element);return element;};
 const cover=make('img','np-artwork',root) as HTMLImageElement;cover.alt='';cover.hidden=true;
 const content=make('div','np-content',root);
 const label=make('div','np-label',content),icon=make('span','np-icon',label),state=make('span','np-state',label);
 icon.textContent='♫';icon.setAttribute('aria-hidden','true');
 const title=make('div','np-title',content),detail=make('div','np-detail',content);
 const time=make('div','np-time',content),progress=root.ownerDocument.createElement('progress');
 progress.max=1;progress.setAttribute('aria-label','Track progress');time.append(progress);
 const elapsed=make('span','np-elapsed',time);
 let selection=options.selection??'auto',previous:string|undefined,showPaused=options.showPaused!==false;
 let snapshot:ReturnType<typeof normalizeSystemMedia>=null,closed=false,pending:Promise<void>|undefined;
 let controller:AbortController|undefined;
 const setArtwork=(value?:string)=>{if(value){if(cover.getAttribute('src')!==value){cover.hidden=false;cover.src=value;}}else{cover.hidden=true;cover.removeAttribute('src');}};
 cover.addEventListener('error',()=>{cover.hidden=true;});
 const clear=()=>{setArtwork();root.hidden=true;root.dataset.state='idle';title.textContent=detail.textContent=state.textContent=elapsed.textContent='';time.hidden=true;progress.value=0;};
 clear();
 const render=()=>{
  const player=choosePlayer(snapshot?.players??[],selection,previous);
  if(!player||(!showPaused&&player.status==='Paused')){previous=undefined;clear();return;}
  setArtwork(player.artwork);previous=player.id;root.hidden=false;root.dataset.state=player.status.toLowerCase();
  title.textContent=player.title;detail.textContent=[player.artist,player.album].filter(Boolean).join(' · ');
  state.textContent=player.status==='Paused'?'Paused':'Now playing';
  const pos=player.positionMs,duration=player.durationMs;
  time.hidden=pos===null||duration===null||duration<=0;
  if(!time.hidden&&pos!==null&&duration!==null){progress.value=Math.min(1,pos/duration);elapsed.textContent=formatTime(Math.min(pos,duration))+' / '+formatTime(duration);}
  else{progress.value=0;elapsed.textContent='';}
 };
 const load=options.load??(async(signal:AbortSignal)=>{
  const response=await fetch('/api/system-media',{signal,cache:'no-store'});
  if(!response.ok)throw Error('System media unavailable');
  return response.json();
 });
 const refresh=()=>{
  if(closed)return Promise.resolve();
  if(pending)return pending;
  controller=new AbortController();
  const timeout=setTimeout(()=>controller?.abort(),5000);
  pending=(async()=>{
   try{snapshot=normalizeSystemMedia(await load(controller!.signal));}catch{snapshot=null;}
   finally{clearTimeout(timeout);}
   if(!closed){render();options.onPlayers?.(snapshot?.players??null);}
  })().finally(()=>{pending=undefined;controller=undefined;});
  return pending;
 };
 const interval=setInterval(()=>{void refresh();},Math.max(1000,options.intervalMs??1500));
 return {refresh,setSelection(value:string){selection=value;render();},setShowPaused(value:boolean){showPaused=value;render();},
  dispose(){if(closed)return;closed=true;clearInterval(interval);controller?.abort();root.hidden=true;root.replaceChildren();}};
}
