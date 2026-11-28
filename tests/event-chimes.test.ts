import {describe,it,expect,vi} from 'vitest';
import {createEventChimes,synthesizeChime,resolveChime} from '../src/event-chimes';
import {createEventOverlay} from '../src/events';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import {parseEventOverrides} from '../src/event-overrides';
import type {SocialSignalV1} from '@myrqyry/chatbus';

function fakeAudio(){
 const sources:any[]=[];
 const context:any={state:'running',sampleRate:24000,destination:{},createBuffer:vi.fn((_channels,n,rate)=>({length:n,sampleRate:rate,copyToChannel:vi.fn()})),
 createBufferSource:vi.fn(()=>{const node={buffer:null,onended:null,connect:vi.fn(),disconnect:vi.fn(),start:vi.fn(),stop:vi.fn()};sources.push(node);return node;}),
 createGain:vi.fn(()=>({gain:{value:0},connect:vi.fn(),disconnect:vi.fn()})),resume:vi.fn(async()=>{context.state='running'}),close:vi.fn(async()=>{context.state='closed'})};
 return {context:context as AudioContext,sources};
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
