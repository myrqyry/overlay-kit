import {expect,it,vi} from 'vitest';
import {createEventSpeech,cleanSpeechText} from '../src/event-speech';
import {createEventOverlay} from '../src/events';
import {sampleSocialSignal} from '../demo/sample-events';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
function engine(){
 const local={voiceURI:'local-en',name:'Local English',lang:'en-US',localService:true,default:true};
 const remote={...local,voiceURI:'remote',localService:false};
 const synth={getVoices:vi.fn(()=>[remote,local]),speaking:false,pending:false,speak:vi.fn(),cancel:vi.fn()};
 const utterance=(text:string)=>({text,onend:null,onerror:null} as unknown as SpeechSynthesisUtterance);
 return {synth,local,remote,player:createEventSpeech(()=>({synth:synth as unknown as SpeechSynthesis,utterance}))};
}
it('removes URLs and controls, bounds text at code points',()=>{
 expect(cleanSpeechText('Hello https://example.com/a www.example.org\n world')).toBe('Hello world');
 expect(Array.from(cleanSpeechText('😀'.repeat(200))).length).toBe(160);
 expect(cleanSpeechText('https://example.com')).toBe('');
});
it('selects only explicit local voices, does not queue or fall back to remote',()=>{
 const {player,synth,local}=engine();
 expect(player.speak('Hi',{voice:'remote',locale:'en'})).toBe(false);
 expect(player.speak('Hi',{voice:'missing',locale:'en'})).toBe(false);
 expect(player.speak('Hi',{locale:'ja'})).toBe(false);
 expect(player.speak('Hello',{locale:'en',rate:1.2,volume:40})).toBe(true);
 expect(synth.speak).toHaveBeenCalledWith(expect.objectContaining({voice:local,rate:1.2,volume:.4,text:'Hello'}));
 player.stop();expect(synth.cancel).toHaveBeenCalledTimes(1);
 player.stop();expect(synth.cancel).toHaveBeenCalledTimes(1);
 synth.pending=true;expect(player.speak('Busy',{locale:'en'})).toBe(false);
 player.dispose();expect(player.speak('No',{locale:'en'})).toBe(false);
});
it('reads eligible displayed alerts only, cancels on pause skip exit and disable, never reads quotes',()=>{
 vi.useFakeTimers();
 const {player,synth}=engine();
 const o=createEventOverlay(document.createElement('div'),{speechEnabled:true,speechMinBits:500,speech:player,durationMs:1000,exit:'none',volume:40});
 try{
  o.receive({...sampleSocialSignal(1,'cheer'),measurements:{bits:499}});
  o.receive({...sampleSocialSignal(2,'cheer'),measurements:{bits:500},message:{id:'quote',text:'DO NOT READ THIS'}});
  expect(synth.speak).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1000);expect(synth.speak).toHaveBeenCalledTimes(1);
  expect(synth.speak.mock.calls[0]?.[0]).not.toMatchObject({text:expect.stringContaining('DO NOT READ')});
  o.pause();expect(synth.cancel).toHaveBeenCalledTimes(1);o.resume();expect(synth.speak).toHaveBeenCalledTimes(1);
  o.receive(sampleSocialSignal(3,'donation'));o.skip();expect(synth.speak).toHaveBeenCalledTimes(2);
  o.configure({speechEnabled:false});expect(synth.cancel).toHaveBeenCalledTimes(2);
  o.receive(sampleSocialSignal(4,'reward-redemption'));o.skip();expect(synth.speak).toHaveBeenCalledTimes(2);
 }finally{o.dispose();vi.useRealTimers();}
});
it('keeps previews silent and scopes options to Events',()=>{
 const {player,synth}=engine();const o=createEventOverlay(document.createElement('div'),{speechEnabled:true,speech:player,audioEnabled:false});
 try{o.receive(sampleSocialSignal(3,'donation'));expect(synth.speak).not.toHaveBeenCalled();}finally{o.dispose();}
 const v=normalizeOptions({eventSpeechEnabled:true,eventSpeechVoice:'local-en',eventSpeechRate:1.2,eventSpeechMinBits:750});
 expect(readOptions(writeOptions(v,'events'),'events')).toMatchObject({eventSpeechEnabled:true,eventSpeechVoice:'local-en',eventSpeechRate:1.2,eventSpeechMinBits:750});
 expect(readOptions(writeOptions(v,'chat'),'chat').eventSpeechEnabled).toBe(false);
});
it('runtime mute survives profile changes without altering saved volume or restarting speech',()=>{
 const {player,synth}=engine();
 const audio={play:vi.fn(()=> 'played' as const),audition:vi.fn(async()=> 'played' as const),unlock:vi.fn(async()=>true),stop:vi.fn(),dispose:vi.fn()};
 const o=createEventOverlay(document.createElement('div'),{speechEnabled:true,speech:player,audio,sound:'bell',volume:40});
 try{
  o.receive(sampleSocialSignal(1,'donation'));expect(synth.speak).toHaveBeenCalledTimes(1);
  o.setMuted(true);expect(synth.cancel).toHaveBeenCalledTimes(1);
  o.configure({volume:55,sound:'marimba'});
  o.receive(sampleSocialSignal(2,'raid'));o.skip();expect(audio.play).not.toHaveBeenCalled();
  o.clear();expect(o.playCueChime('arcade')).toBe(false);
  o.setMuted(false);expect(o.playCueChime('arcade')).toBe(true);
  expect(audio.play).toHaveBeenCalledWith('arcade',55);
 }finally{o.dispose();}
});
