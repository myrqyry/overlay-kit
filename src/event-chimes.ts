import type {AlertKind} from './event-overrides';

export const EVENT_SOUNDS=['off','auto','bell','pluck','arcade','soft'] as const;
export type EventSound=typeof EVENT_SOUNDS[number];
type Chime=Exclude<EventSound,'auto'|'off'>;
export type ChimeResult='played'|'blocked'|'unavailable'|'muted';
const byKind:Record<AlertKind,Chime>={
  subscription:'bell','gift-subscription':'bell',raid:'arcade',follow:'pluck',
  cheer:'soft',donation:'bell','reward-redemption':'soft',shoutout:'pluck','ad-break':'soft',
};
export function resolveChime(sound:EventSound,kind:AlertKind):Chime|'off' {
  return sound==='auto'?byKind[kind]:EVENT_SOUNDS.includes(sound)?sound:'off';
}
type Note={hz:number;start:number;duration:number};
const phrases:Record<Chime,readonly Note[]>={
  bell:[{hz:659.255,start:0,duration:.40},{hz:880,start:.14,duration:.46}],
  pluck:[{hz:523.251,start:0,duration:.18},{hz:783.991,start:.105,duration:.25}],
  arcade:[{hz:523.251,start:0,duration:.10},{hz:659.255,start:.10,duration:.10},{hz:783.991,start:.20,duration:.10},{hz:1046.502,start:.30,duration:.24}],
  soft:[{hz:440,start:0,duration:.38},{hz:659.255,start:.10,duration:.43}],
};
/** Original short two/three-tone cues, bounded peak and tapered endpoints. */
export function synthesizeChime(sound:Chime,sampleRate:number):Float32Array {
  const rate=Math.max(8000,Math.min(192000,Math.round(sampleRate)||48000));
  const notes=phrases[sound],duration=Math.max(...notes.map(n=>n.start+n.duration));
  const pcm=new Float32Array(Math.ceil(duration*rate)+1);
  for(const note of notes){
    const start=Math.round(note.start*rate),length=Math.round(note.duration*rate);
    for(let i=0;i<length;i++){
      const t=i/rate,phase=2*Math.PI*note.hz*t;
      const attack=Math.min(1,t/.012),release=Math.max(0,Math.min(1,(note.duration-t)/.055));
      const decay=Math.exp(-t*(sound==='pluck'?10:sound==='bell'?5:2.6));
      const tone=sound==='bell'?.72*Math.sin(phase)+.18*Math.sin(phase*2.01)+.10*Math.sin(phase*3.01)
        :sound==='pluck'?.72*Math.sin(phase)+.2*Math.sin(phase*2)+.08*Math.sin(phase*3)
        :sound==='arcade'?.66*Math.sin(phase)+.23*Math.sin(phase*3)+.11*Math.sin(phase*5)
        :Math.sin(phase);
      pcm[start+i]+=.34*attack*release*decay*tone;
    }
  }
  return pcm;
}

type Active={source:AudioBufferSourceNode;gain:GainNode};
export interface EventChimes {
  play(sound:Chime|'off',volume:number):ChimeResult;
  audition(sound:Chime|'off',volume:number):Promise<ChimeResult>;
  unlock():Promise<boolean>;
  stop():void;
  dispose():void;
}
export function createEventChimes(factory:()=>AudioContext=()=>new AudioContext()):EventChimes {
  let context:AudioContext|undefined,active:Active|undefined,resuming:Promise<boolean>|undefined;
  let disposed=false,epoch=0;
  let cancelAudition:(()=>void)|undefined;
  const buffers=new Map<Chime,AudioBuffer>();
  const getContext=()=>{
    if(disposed)return;
    try{return context??=factory();}catch{return undefined;}
  };
  const disconnect=(voice:Active)=>{
    voice.source.onended=null;
    voice.source.disconnect();voice.gain.disconnect();
  };
  function stop(){
    epoch++;
    cancelAudition?.();cancelAudition=undefined;
    const voice=active;active=undefined;
    if(!voice)return;
    try{voice.source.stop();}catch{/* Already ended. */}
    disconnect(voice);
  }
  function resume(gesture=false):Promise<boolean>{
    const ctx=getContext();
    if(!ctx||ctx.state==='closed')return Promise.resolve(false);
    if(ctx.state==='running')return Promise.resolve(true);
    if(!resuming||gesture){
      try{
        // Retry during explicit activation: an earlier autoplay-blocked
        // resume can remain pending until a real interaction.
        const attempt=ctx.resume().then(()=>!disposed&&ctx.state==='running',()=>false).finally(()=>{if(resuming===attempt)resuming=undefined;});
        resuming=attempt;
      }catch{return Promise.resolve(false);}
    }
    return resuming;
  }
  function play(sound:Chime|'off',volume:number):ChimeResult{
    stop();
    if(disposed)return 'unavailable';
    if(sound==='off'||!Number.isFinite(volume)||volume<=0)return 'muted';
    const ctx=getContext();if(!ctx||ctx.state==='closed')return 'unavailable';
    if(ctx.state!=='running'){void resume();return 'blocked';}
    try{
      let buffer=buffers.get(sound);
      if(!buffer){
        const pcm=synthesizeChime(sound,ctx.sampleRate);
        buffer=ctx.createBuffer(1,pcm.length,ctx.sampleRate);
        buffer.copyToChannel(pcm,0);buffers.set(sound,buffer);
      }
      const source=ctx.createBufferSource(),gain=ctx.createGain();
      const voice={source,gain};active=voice;
      source.buffer=buffer;gain.gain.value=Math.min(100,Math.max(0,volume))/100;
      source.connect(gain);gain.connect(ctx.destination);
      source.onended=()=>{if(active===voice){active=undefined;disconnect(voice);}};
      source.start();return 'played';
    }catch{stop();return 'unavailable';}
  }
  async function audition(sound:Chime|'off',volume:number):Promise<ChimeResult>{
    const result=play(sound,volume);
    if(result!=='blocked')return result;
    const request=epoch;
    // Only an explicit audition may play just after a gesture unlock.
    // Never retain a delayed cue across another request or page disposal.
    let timer:ReturnType<typeof setTimeout>|undefined;
    const cancelled=new Promise<false>(resolve=>{
      cancelAudition=()=>{if(timer!==undefined)clearTimeout(timer);resolve(false);};
      timer=setTimeout(()=>resolve(false),400);
    });
    try{
      const ready=await Promise.race([resume(true),cancelled]);
      return ready&&!disposed&&request===epoch?play(sound,volume):'blocked';
    }finally{
      if(timer!==undefined)clearTimeout(timer);
      if(request===epoch)cancelAudition=undefined;
    }
  }
  return {play,audition,unlock:()=>resume(true),stop,dispose(){
    if(disposed)return;disposed=true;stop();buffers.clear();
    if(context&&context.state!=='closed')void context.close().catch(()=>{});
    context=undefined;
  }};
}
