import {describe,it,expect,vi} from 'vitest';
import {createEventChimes,synthesizeChime,resolveChime} from '../src/event-chimes';
import {createEventOverlay} from '../src/events';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import {parseEventOverrides} from '../src/event-overrides';
import type {SocialSignalV1} from '@myrqyry/chatbus';

function fakeAudio(){
 const sources:any[]=[],gains:any[]=[];
 const context:any={state:'running',currentTime:0,sampleRate:24000,destination:{},createBuffer:vi.fn((_channels,n,rate)=>({length:n,sampleRate:rate,copyToChannel:vi.fn()})),
 createBufferSource:vi.fn(()=>{const node={buffer:null,onended:null,connect:vi.fn(),disconnect:vi.fn(),start:vi.fn(),stop:vi.fn()};sources.push(node);return node;}),
 createGain:vi.fn(()=>{const g={gain:{value:0,setValueAtTime:vi.fn(),linearRampToValueAtTime:vi.fn(),exponentialRampToValueAtTime:vi.fn(),cancelScheduledValues:vi.fn(),cancelAndHoldAtTime:vi.fn()},connect:vi.fn(),disconnect:vi.fn()};gains.push(g);return g;}),decodeAudioData:vi.fn(),resume:vi.fn(async()=>{context.state='running'}),close:vi.fn(async()=>{context.state='closed'})};
 return {context:context as AudioContext,sources,gains};
}
const signal=(id:string,type:SocialSignalV1['event']['type']='raid'):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden'},event:{id,type,occurredAtMs:1,receivedAtMs:1}});
describe('local event chimes',()=>{
 it('renders distinct finite, bounded, click-free PCM with short duration',()=>{
  const sounds=['bell','pluck','arcade','soft'] as const;
  const buffers=sounds.map(sound=>synthesizeChime(sound,24000));
  for(const pcm of buffers){
   expect(pcm.length).toBeLessThanOrEqual(24000);
   expect(pcm[0]).toBe(0);expect(pcm.at(-1)).toBe(0);
   expect(pcm.every(x=>Number.isFinite(x)&&Math.abs(x)<=.8)).toBe(true);
   expect(pcm.some(x=>Math.abs(x)>.05)).toBe(true);
  }
  expect(new Set(buffers.map(pcm=>Array.from(pcm.slice(100,200)).join(','))).size).toBe(4);
  expect(resolveChime('auto','raid')).not.toBe(resolveChime('auto','follow'));
  expect(resolveChime('off','raid')).toBe('off');
 });
 it('creates audio lazily, replaces old voices, and closes the single context on dispose',()=>{
  const {context,sources}=fakeAudio(),factory=vi.fn(()=>context),audio=createEventChimes(factory);
  expect(audio.play('off',50)).toBe('muted');expect(factory).not.toHaveBeenCalled();
  expect(audio.play('bell',30)).toBe('played');expect(audio.play('pluck',20)).toBe('played');
  expect(factory).toHaveBeenCalledTimes(1);expect(sources).toHaveLength(2);expect(sources[0].stop).toHaveBeenCalledTimes(1);
  audio.dispose();expect(sources[1].stop).toHaveBeenCalledTimes(1);expect(context.close).toHaveBeenCalledTimes(1);
  expect(audio.play('bell',30)).toBe('unavailable');
 });
 it('does not replay blocked alerts when the context eventually resumes',async()=>{
  const {context,sources}=fakeAudio();Object.defineProperty(context,'state',{value:'suspended',writable:true});
  let resume!:()=>void;vi.mocked(context.resume).mockImplementation(()=>new Promise<void>(r=>{resume=()=>{Object.defineProperty(context,'state',{value:'running'});r();};}));
  const audio=createEventChimes(()=>context);
  expect(audio.play('bell',30)).toBe('blocked');expect(audio.play('pluck',30)).toBe('blocked');
  expect(context.resume).toHaveBeenCalledTimes(1);expect(sources).toHaveLength(0);
  resume();await Promise.resolve();expect(sources).toHaveLength(0);
  expect(audio.play('soft',30)).toBe('played');audio.dispose();
 });
 it('retries suspended audio on explicit interaction and cancels pending audition on dispose',async()=>{
  vi.useFakeTimers();
  try{
   const {context,sources}=fakeAudio();Object.defineProperty(context,'state',{value:'suspended',writable:true});
   vi.mocked(context.resume).mockImplementation(()=>new Promise<void>(()=>{}));
   const audio=createEventChimes(()=>context);
   expect(audio.play('bell',30)).toBe('blocked');
   const audition=audio.audition('arcade',30);
   expect(context.resume).toHaveBeenCalledTimes(2);
   expect(vi.getTimerCount()).toBe(1);
   audio.dispose();
   expect(await audition).toBe('blocked');
   expect(vi.getTimerCount()).toBe(0);expect(sources).toHaveLength(0);
  }finally{vi.useRealTimers();}
 });
 it('plays once on presentation, not receipt, reconfigure or duplicate; clears active sound',()=>{
  vi.useFakeTimers();
  const audio={play:vi.fn(()=> 'played' as const),stop:vi.fn(),unlock:vi.fn(async()=>true),dispose:vi.fn(),audition:vi.fn(async()=> 'played' as const)};
  const overlay=createEventOverlay(document.createElement('div'),{sound:'bell',volume:35,audio,durationMs:1000,exit:'none',overrides:[{kind:'follow',settings:{sound:'off'}}]});
  try{
   overlay.receive(signal('one'));overlay.receive(signal('one'));overlay.receive(signal('two','follow'));overlay.receive(signal('three','cheer'));
   expect(audio.play).toHaveBeenCalledTimes(1);expect(audio.play).toHaveBeenCalledWith('bell',35);
   overlay.configure({fontSize:50});expect(audio.play).toHaveBeenCalledTimes(1);
   vi.advanceTimersByTime(1000);expect(audio.play).toHaveBeenCalledTimes(1);
   vi.advanceTimersByTime(1000);expect(audio.play).toHaveBeenCalledTimes(2);
   overlay.clear();expect(audio.stop).toHaveBeenCalled();
  }finally{overlay.dispose();expect(audio.dispose).toHaveBeenCalledTimes(1);vi.useRealTimers();}
 });
 it('round-trips global sound and volume and per-type overrides',()=>{
  const settings=normalizeOptions({eventSound:'auto',eventVolume:35,eventOverrides:JSON.stringify([{kind:'raid',settings:{sound:'arcade'}}])});
  expect(readOptions('?'+writeOptions(settings,'events'),'events')).toMatchObject({eventSound:'auto',eventVolume:35});
  expect(parseEventOverrides(settings.eventOverrides)[0]?.settings.sound).toBe('arcade');
  expect(normalizeOptions({})).toMatchObject({eventSound:'off'});
 });
});

it('adds five distinct original cues with finite tapered PCM and tier-based transposition',()=>{
 const sounds=['marimba','glass-chord','lo-fi','fanfare','sparkle'] as const;
 const all=sounds.map(sound=>synthesizeChime(sound,24000));
 for(const pcm of all){
  expect(pcm.length).toBeLessThan(24000);expect(pcm[0]).toBe(0);expect(pcm.at(-1)).toBe(0);
  expect(pcm.every(x=>Number.isFinite(x)&&Math.abs(x)<=.8)).toBe(true);
  expect(pcm.some(x=>Math.abs(x)>.05)).toBe(true);
 }
 expect(new Set(all.map(p=>p.slice(100,300).join(','))).size).toBe(5);
 expect(synthesizeChime('marimba',24000,'2000')).not.toEqual(all[0]);
 expect(synthesizeChime('marimba',24000,'3000')).not.toEqual(synthesizeChime('marimba',24000,'2000'));
 expect(synthesizeChime('marimba',24000,'unknown')).toEqual(all[0]);
 expect(normalizeOptions({eventSound:'sparkle'}).eventSound).toBe('sparkle');
});
it('schedules a short release instead of disconnecting an interrupted voice immediately',()=>{
 const {context,sources,gains}=fakeAudio();const audio=createEventChimes(()=>context);
 audio.play('bell',50);audio.stop();
 expect(gains[0].gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(.0001,.015);
 expect(sources[0].stop).toHaveBeenCalledWith(.015);
 expect(sources[0].disconnect).not.toHaveBeenCalled();
 sources[0].onended();expect(sources[0].disconnect).toHaveBeenCalledTimes(1);
 audio.dispose();
});
it('accepts only bounded local clip bytes and decoded buffers, keeps one clip and rejects late decode after disposal',async()=>{
 const {context,sources}=fakeAudio(),audio=createEventChimes(()=>context);
 const blob=new Blob([new Uint8Array(32)],{type:'audio/wav'});
 Object.defineProperty(blob,'arrayBuffer',{value:async()=>new ArrayBuffer(32)});
 expect(await audio.setLocalClip(new Blob(['x'],{type:'text/html'}))).toBe(false);
 expect(await audio.setLocalClip(new Blob([new Uint8Array(2*1024*1024+1)],{type:'audio/wav'}))).toBe(false);
 expect(context.decodeAudioData).not.toHaveBeenCalled();
 const buffer={duration:1,numberOfChannels:1,sampleRate:24000,length:24000,getChannelData:()=>new Float32Array(24000),copyFromChannel:vi.fn(),copyToChannel:vi.fn()};
 vi.mocked(context.decodeAudioData).mockResolvedValueOnce({...buffer,duration:6} as AudioBuffer);
 expect(await audio.setLocalClip(blob)).toBe(false);
 vi.mocked(context.decodeAudioData).mockResolvedValueOnce(buffer as AudioBuffer);
 expect(await audio.setLocalClip(blob)).toBe(true);
 expect(audio.playLocal(35)).toBe('played');expect(sources[0].buffer).toBe(buffer);
 let resolve!:(b:AudioBuffer)=>void;
 vi.mocked(context.decodeAudioData).mockImplementationOnce(()=>new Promise<AudioBuffer>(r=>{resolve=r;}));
 const pending=audio.setLocalClip(blob);
 await vi.waitFor(()=>expect(resolve).toBeTypeOf('function'));
 expect(await audio.setLocalClip(blob)).toBe(false);
 audio.dispose();resolve(buffer as AudioBuffer);expect(await pending).toBe(false);
 expect(audio.playLocal(30)).toBe('unavailable');
});
it('passes subscription tier evidence through actual alert presentation',()=>{
 vi.useFakeTimers();
 const audio={play:vi.fn(()=> 'played' as const),stop:vi.fn(),unlock:vi.fn(async()=>true),dispose:vi.fn(),audition:vi.fn(async()=> 'played' as const)};
 const overlay=createEventOverlay(document.createElement('div'),{sound:'sparkle',volume:35,audio,durationMs:1000,exit:'none'});
 try{
  const s=signal('tier','subscription');
  overlay.receive({...s,event:{...s.event,tier:'3000'}});
  expect(audio.play).toHaveBeenCalledWith('sparkle',35,'3000');
 }finally{overlay.dispose();vi.useRealTimers();}
});
it('bounds cached pitch variants and releasing voices during rapid replacement',()=>{
 const {context,sources}=fakeAudio(),audio=createEventChimes(()=>context);
 for(const sound of ['marimba','glass-chord','lo-fi','fanfare','sparkle'] as const)for(const tier of ['1000','2000','3000'])audio.play(sound,50,tier);
 expect(sources.filter(s=>!s.disconnect.mock.calls.length)).toHaveLength(2);
 const count=vi.mocked(context.createBuffer).mock.calls.length;
 audio.play('sparkle',50,'3');expect(context.createBuffer).toHaveBeenCalledTimes(count);
 audio.play('marimba',50,'1');expect(context.createBuffer).toHaveBeenCalledTimes(count+1);
 audio.dispose();expect(sources.every(s=>s.disconnect.mock.calls.length===1)).toBe(true);
});
