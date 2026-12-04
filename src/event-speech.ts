import type {OverlayLocale} from './overlay-locale';

export type SpeechSettings={voice?:string;locale?:OverlayLocale;rate?:number;volume?:number};
type Engine={synth:SpeechSynthesis;utterance:(text:string)=>SpeechSynthesisUtterance};
function browserEngine():Engine|undefined{
 if(typeof window==='undefined'||!window.speechSynthesis||typeof SpeechSynthesisUtterance!=='function')return;
 return {synth:window.speechSynthesis,utterance:text=>new SpeechSynthesisUtterance(text)};
}
export function normalizeSpeechVoice(value:unknown):string{
 return typeof value==='string'&&value.length<=256&&!/[\p{C}]/u.test(value)?value.trim():'';
}
export function localSpeechVoices(synth?:SpeechSynthesis):SpeechSynthesisVoice[]{
 try{return (synth??browserEngine()?.synth)?.getVoices().filter(v=>v.localService===true&&!!normalizeSpeechVoice(v.voiceURI)).slice(0,128)??[];}
 catch{return [];}
}
export function cleanSpeechText(text:string):string{
 const clean=text.slice(0,2048).replace(/(?:\b[a-z][a-z0-9+.-]{1,20}:\/\/|\bwww\.)\S+/giu,' ').replace(/\b(?:mailto|data|javascript):\S+/giu,' ').replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/gu,' ').trim();
 return Array.from(clean).slice(0,160).join('').trim();
}
export interface EventSpeech{
 speak(text:string,settings?:SpeechSettings):boolean;
 stop():void;
 dispose():void;
}
/** No application-side queue, network or timers. Only cancel an owned
 * utterance. The native SpeechSynthesis cancellation API is engine-wide. */
export function createEventSpeech(getEngine:()=>Engine|undefined=browserEngine):EventSpeech{
 let disposed=false,active:{synth:SpeechSynthesis;utterance:SpeechSynthesisUtterance}|undefined;
 function stop(){
  const current=active;active=undefined;if(!current)return;
  current.utterance.onend=null;current.utterance.onerror=null;
  try{current.synth.cancel();}catch{}
 }
 return {
  speak(text,settings={}){
   stop();if(disposed)return false;
   const content=cleanSpeechText(text);
   const volume=settings.volume??35;
   if(!content||!Number.isFinite(volume)||volume<=0)return false;
   try{
    const engine=getEngine();if(!engine||engine.synth.speaking||engine.synth.pending||engine.synth.paused)return false;
    const voices=localSpeechVoices(engine.synth),lang=(settings.locale??'en').toLowerCase();
    const matching=voices.filter(v=>v.lang.toLowerCase()===lang||v.lang.toLowerCase().split('-')[0]===lang.split('-')[0]);
    const voice=settings.voice?voices.find(v=>v.voiceURI===settings.voice):matching.find(v=>v.default)||matching[0];
    if(!voice)return false;
    const utterance=engine.utterance(content);
    utterance.voice=voice;utterance.lang=voice.lang;
    utterance.rate=Number.isFinite(settings.rate)?Math.max(.75,Math.min(1.5,settings.rate!)):1;
    utterance.volume=Math.min(100,volume)/100;
    const owned={synth:engine.synth,utterance};active=owned;
    utterance.onend=utterance.onerror=()=>{if(active===owned)active=undefined;};
    engine.synth.speak(utterance);return true;
   }catch{stop();return false;}
  },
  stop,
  dispose(){disposed=true;stop();},
 };
}
