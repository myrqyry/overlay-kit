import type {AlertKind} from './event-overrides';

export const EVENT_SOUNDS=['off','auto','bell','pluck','arcade','soft','marimba','glass-chord','lo-fi','fanfare','sparkle'] as const;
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
  marimba:[{hz:392,start:0,duration:.25},{hz:523.251,start:.12,duration:.25},{hz:659.255,start:.24,duration:.36}],
  'glass-chord':[{hz:523.251,start:0,duration:.65},{hz:659.255,start:.04,duration:.61},{hz:783.991,start:.08,duration:.57}],
  'lo-fi':[{hz:349.228,start:0,duration:.36},{hz:440,start:.16,duration:.37},{hz:523.251,start:.30,duration:.39}],
  fanfare:[{hz:392,start:0,duration:.16},{hz:523.251,start:.16,duration:.16},{hz:659.255,start:.32,duration:.16},{hz:783.991,start:.48,duration:.35}],
  sparkle:[{hz:783.991,start:0,duration:.15},{hz:987.767,start:.07,duration:.15},{hz:1174.659,start:.14,duration:.18},{hz:1567.982,start:.21,duration:.3}],
};
const modern=new Set<Chime>(['marimba','glass-chord','lo-fi','fanfare','sparkle']);
function pitchSteps(sound:Chime,tier?:string):number{
 if(!modern.has(sound))return 0;
 return tier==='2'||tier==='2000'?3:tier==='3'||tier==='3000'?7:0;
}
/** Original short cues, bounded peak and tapered endpoints. */
export function synthesizeChime(sound:Chime,sampleRate:number,tier?:string):Float32Array {
  const rate=Math.max(8000,Math.min(192000,Math.round(sampleRate)||48000));
  const pitch=2**(pitchSteps(sound,tier)/12);
  const notes=phrases[sound],duration=Math.max(...notes.map(n=>n.start+n.duration));
  const pcm=new Float32Array(Math.ceil(duration*rate)+1);
  for(const note of notes){
    const start=Math.round(note.start*rate),length=Math.round(note.duration*rate);
    for(let i=0;i<length;i++){
      const t=i/rate,phase=2*Math.PI*note.hz*pitch*t;
      const attack=Math.min(1,t/.012),release=Math.max(0,Math.min(1,(note.duration-t)/.055));
      const decay=Math.exp(-t*(sound==='pluck'?10:sound==='bell'?5:sound==='marimba'?8:sound==='sparkle'?6:2.6));
      const tone=sound==='bell'?.72*Math.sin(phase)+.18*Math.sin(phase*2.01)+.10*Math.sin(phase*3.01)
        :sound==='pluck'?.72*Math.sin(phase)+.2*Math.sin(phase*2)+.08*Math.sin(phase*3)
        :sound==='arcade'?.66*Math.sin(phase)+.23*Math.sin(phase*3)+.11*Math.sin(phase*5)
        :sound==='marimba'?.83*Math.sin(phase)+.13*Math.sin(phase*3.99)+.04*(note.hz*pitch*9<rate/2?Math.sin(phase*9):0)
        :sound==='glass-chord'?.72*Math.sin(phase)+.20*Math.sin(phase*2.76)+.08*(note.hz*pitch*5.4<rate/2?Math.sin(phase*5.4):0)
        :sound==='lo-fi'?.87*Math.sin(phase+.018*Math.sin(2*Math.PI*4*t))+.13*Math.sin(phase*2)
        :sound==='fanfare'?.68*Math.sin(phase)+.22*Math.sin(phase*2)+.10*Math.sin(phase*3)
        :sound==='sparkle'?.74*Math.sin(phase)+.18*(note.hz*pitch*2.02<rate/2?Math.sin(phase*2.02):0)+.08*(note.hz*pitch*4.07<rate/2?Math.sin(phase*4.07):0)
        :Math.sin(phase);
      pcm[start+i]+=.34*attack*release*decay*tone;
    }
  }
  // A chord can overlap more notes than the original phrases.
  let peak=0;for(const sample of pcm)peak=Math.max(peak,Math.abs(sample));
  if(peak>.8)for(let i=0;i<pcm.length;i++)pcm[i]*=.8/peak;
  return pcm;
}

type Active={source:AudioBufferSourceNode;gain:GainNode;level:number};
const RELEASE_SECONDS=.015;
const LOCAL_AUDIO_TYPES=new Set(['audio/wav','audio/x-wav','audio/wave','audio/mpeg','audio/ogg','audio/webm','audio/flac','audio/mp4','audio/aac']);
const MAX_LOCAL_BYTES=2*1024*1024,MAX_LOCAL_SECONDS=5;
export interface EventChimes {
  play(sound:Chime|'off',volume:number,tier?:string):ChimeResult;
  audition(sound:Chime|'off',volume:number,tier?:string):Promise<ChimeResult>;
  unlock():Promise<boolean>;
  stop():void;
  dispose():void;
}
export function createEventChimes(factory:()=>AudioContext=()=>new AudioContext()):EventChimes & {setLocalClip(file:Blob|null):Promise<boolean>;playLocal(volume:number):ChimeResult} {
  let context:AudioContext|undefined,active:Active|undefined,resuming:Promise<boolean>|undefined;
  let disposed=false,epoch=0,clipEpoch=0,decoding=false;
  let local:AudioBuffer|undefined,retiring:Active|undefined;
  let cancelAudition:(()=>void)|undefined;
  const buffers=new Map<string,AudioBuffer>();
  const getContext=()=>{
    if(disposed)return;
    try{return context??=factory();}catch{return undefined;}
  };
  const disconnect=(voice:Active)=>{
    voice.source.onended=null;
    voice.source.disconnect();voice.gain.disconnect();
  };
  function hardStop(voice:Active){
    try{voice.source.stop();}catch{/* Already ended. */}
    disconnect(voice);
  }
  function stop(){
    epoch++;
    cancelAudition?.();cancelAudition=undefined;
    const voice=active;active=undefined;
    if(!voice)return;
    // Only one releasing voice may overlap the active voice.
    if(retiring){hardStop(retiring);retiring=undefined;}
    const ctx=context;
    if(!ctx||ctx.state!=='running'||disposed){hardStop(voice);return;}
    try{
      const now=ctx.currentTime,end=now+RELEASE_SECONDS,param=voice.gain.gain;
      param.cancelScheduledValues(now);
      param.setValueAtTime(voice.level,now);
      if(voice.level>.0001)param.exponentialRampToValueAtTime(.0001,end);
      else param.linearRampToValueAtTime(0,end);
      retiring=voice;
      voice.source.stop(end);
    }catch{retiring=undefined;hardStop(voice);}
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
  function startBuffer(ctx:AudioContext,buffer:AudioBuffer,volume:number):ChimeResult{
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    const level=Math.min(100,Math.max(0,volume))/100;
    const voice={source,gain,level};active=voice;
    source.buffer=buffer;gain.gain.value=level;
    source.connect(gain);gain.connect(ctx.destination);
    source.onended=()=>{
      if(active===voice)active=undefined;
      if(retiring===voice)retiring=undefined;
      disconnect(voice);
    };
    source.start();return 'played';
  }
  function play(sound:Chime|'off',volume:number,tier?:string):ChimeResult{
    stop();
    if(disposed)return 'unavailable';
    if(sound==='off'||!Number.isFinite(volume)||volume<=0)return 'muted';
    const ctx=getContext();if(!ctx||ctx.state==='closed')return 'unavailable';
    if(ctx.state!=='running'){void resume();return 'blocked';}
    try{
      const key=sound+':'+pitchSteps(sound,tier);
      let buffer=buffers.get(key);
      if(!buffer){
        const pcm=synthesizeChime(sound,ctx.sampleRate,tier);
        buffer=ctx.createBuffer(1,pcm.length,ctx.sampleRate);
        buffer.copyToChannel(pcm,0);
        // Fixed finite key space; cap resident buffers further.
        if(buffers.size>=12)buffers.delete(buffers.keys().next().value!);
        buffers.set(key,buffer);
      }
      return startBuffer(ctx,buffer,volume);
    }catch{stop();return 'unavailable';}
  }
  async function setLocalClip(file:Blob|null):Promise<boolean>{
    if(disposed)return false;
    if(file===null){clipEpoch++;local=undefined;stop();return true;}
    if(decoding||!LOCAL_AUDIO_TYPES.has(file.type.toLowerCase())||file.size<=0||file.size>MAX_LOCAL_BYTES)return false;
    const ctx=getContext();if(!ctx||ctx.state==='closed')return false;
    const request=++clipEpoch;decoding=true;
    try{
      const bytes=await file.arrayBuffer();
      if(disposed||request!==clipEpoch)return false;
      const decoded=await ctx.decodeAudioData(bytes);
      if(disposed||request!==clipEpoch||!Number.isFinite(decoded.duration)||decoded.duration<=0||decoded.duration>MAX_LOCAL_SECONDS||
        !Number.isSafeInteger(decoded.numberOfChannels)||decoded.numberOfChannels<1||decoded.numberOfChannels>2||
        !Number.isFinite(decoded.sampleRate)||decoded.sampleRate<8000||decoded.sampleRate>192000||
        !Number.isSafeInteger(decoded.length)||decoded.length<=0||decoded.length>decoded.sampleRate*MAX_LOCAL_SECONDS)return false;
      // Taper decoded endpoints and cap peak without another PCM allocation.
      let peak=0;
      for(let c=0;c<decoded.numberOfChannels;c++){
        const pcm=decoded.getChannelData(c);
        for(const value of pcm){if(!Number.isFinite(value))return false;peak=Math.max(peak,Math.abs(value));}
      }
      const scale=peak>.8?.8/peak:1,fade=Math.max(1,Math.min(Math.floor(decoded.length/2),Math.round(decoded.sampleRate*RELEASE_SECONDS)));
      for(let c=0;c<decoded.numberOfChannels;c++){
        const pcm=decoded.getChannelData(c);
        for(let i=0;i<pcm.length;i++)pcm[i]*=scale*Math.min(1,i/fade,(pcm.length-1-i)/fade);
      }
      local=decoded;return true;
    }catch{return false;}finally{decoding=false;}
  }
  function playLocal(volume:number):ChimeResult{
    stop();if(disposed||!local)return 'unavailable';
    if(!Number.isFinite(volume)||volume<=0)return 'muted';
    const ctx=getContext();if(!ctx||ctx.state==='closed')return 'unavailable';
    if(ctx.state!=='running'){void resume();return 'blocked';}
    try{return startBuffer(ctx,local,volume);}catch{stop();return 'unavailable';}
  }
  async function audition(sound:Chime|'off',volume:number,tier?:string):Promise<ChimeResult>{
    const result=play(sound,volume,tier);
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
      return ready&&!disposed&&request===epoch?play(sound,volume,tier):'blocked';
    }finally{
      if(timer!==undefined)clearTimeout(timer);
      if(request===epoch)cancelAudition=undefined;
    }
  }
  return {play,audition,setLocalClip,playLocal,unlock:()=>resume(true),stop,dispose(){
    if(disposed)return;disposed=true;clipEpoch++;stop();if(retiring){hardStop(retiring);retiring=undefined;}local=undefined;buffers.clear();
    if(context&&context.state!=='closed')void context.close().catch(()=>{});
    context=undefined;
  }};
}
