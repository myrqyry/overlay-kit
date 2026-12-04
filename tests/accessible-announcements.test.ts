import {expect,it,vi} from 'vitest';
import {createLiveAnnouncements,chatAnnouncement} from '../src/accessible-announcements';
import {createEventOverlay} from '../src/events';
import {createEngagementWidget} from '../src/engagement-widget';
import {sampleSocialSignal} from '../demo/sample-events';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage} from '../src/chatbus';
import type {SocialSignalV1,EngagementEvidence} from '@myrqyry/chatbus';

it('allocates no region while off; bounds output, samples bursts and clears without queued work',()=>{
 let now=0;const host=document.createElement('div'),a=createLiveAnnouncements(host,'Chat',()=>now);
 const read=vi.fn(()=> 'hello');
 expect(a.announce(read)).toBe(false);expect(read).not.toHaveBeenCalled();expect(host.childNodes).toHaveLength(0);
 a.configure(true);const region=host.querySelector('[aria-live="polite"]')!;
 expect(region.getAttribute('aria-atomic')).toBe('true');expect(region.textContent).toBe('');
 expect(a.announce(read)).toBe(true);expect(region.textContent).toBe('hello');
 for(let i=0;i<100;i++)expect(a.announce(()=> 'flood')).toBe(false);
 now=2000;expect(a.announce(()=> 'x'.repeat(1000))).toBe(true);expect(region.textContent!.length).toBeLessThanOrEqual(400);
 a.clear();expect(region.textContent).toBe('');
 a.configure(false);expect(host.childNodes).toHaveLength(0);
 a.configure(true);a.dispose();a.configure(true);expect(host.childNodes).toHaveLength(0);
});
it('uses original normalized parts and never reads artwork URLs or HTML',()=>{
 const msg:DisplayMessage={id:'a',timestamp:1,user:{name:'Fox',badges:[]},parts:[{type:'text',text:'こんにちは '},{type:'emote',emote:{id:'h',code:'heart',url:'https://secret.invalid/image',overlays:[],modifiers:[]},bits:100},{type:'media',text:'https://secret.invalid',mediaType:'gif',url:'https://secret.invalid',alt:'a cat'}]};
 expect(chatAnnouncement(msg)).toBe('Fox: こんにちは heart (100 bits) a cat');
});
it('announces only newly displayed alerts, including actual queue advancement',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const root=document.createElement('div'),onAnnouncement=vi.fn();
 const e=createEventOverlay(root,{audioEnabled:false,exit:'none',durationMs:2000,onAnnouncement});
 try{
  const first=sampleSocialSignal(1,'raid'),second=sampleSocialSignal(2,'cheer');
  e.receive(first);e.receive(first);e.receive(second);
  expect(onAnnouncement).toHaveBeenCalledTimes(1);
  expect(onAnnouncement.mock.calls[0]![0]).toContain('raid');
  e.configure({fontSize:40});expect(onAnnouncement).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(2000);expect(onAnnouncement).toHaveBeenCalledTimes(2);
  e.clear();expect(onAnnouncement).toHaveBeenLastCalledWith(null);
 }finally{e.dispose();vi.useRealTimers();}
});
it('engagement announces visible phase changes, not progress, duplicates, replay or restyling',()=>{
 const root=document.createElement('div'),onAnnouncement=vi.fn(),w=createEngagementWidget(root,{poll:true,onAnnouncement});
 const signal=(phase:EngagementEvidence['phase'],time:number,origin:'live'|'replay'='live'):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin},event:{type:'poll',id:String(time),occurredAtMs:time,receivedAtMs:time},engagement:{kind:'poll',id:'p',phase,title:'Choice'}});
 try{
  w.receive(signal('begin',1));w.receive(signal('begin',1));w.receive(signal('progress',2));
  w.configure({position:'top'});expect(onAnnouncement).toHaveBeenCalledTimes(1);
  w.receive(signal('end',3));expect(onAnnouncement).toHaveBeenCalledTimes(2);
  w.receive({...signal('begin',4,'replay'),engagement:{kind:'poll',id:'q',phase:'begin',title:'Replay'}});expect(onAnnouncement).toHaveBeenCalledTimes(2);
 }finally{w.dispose();}
});
it('keeps source options off by default and independent',()=>{
 const settings=normalizeOptions({chatAccessibleLiveRegions:true,eventAccessibleLiveRegions:true});
 expect(readOptions(writeOptions(settings,'chat'),'chat')).toMatchObject({chatAccessibleLiveRegions:true,eventAccessibleLiveRegions:false});
 expect(readOptions(writeOptions(settings,'events'),'events')).toMatchObject({eventAccessibleLiveRegions:true,chatAccessibleLiveRegions:false});
});
