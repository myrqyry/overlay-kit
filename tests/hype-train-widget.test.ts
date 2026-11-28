import {describe,it,expect,vi} from 'vitest';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {createHypeTrainWidget} from '../src/hype-train-widget';
import {formatSocialAlert} from '../src/events';
import {applyEventTemplate,parseEventTemplates} from '../src/event-templates';
const train=(id:string,phase:'begin'|'progress'|'end',time:number,level=1,channel='garden'):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelId:channel,channelName:channel,origin:'test'},event:{type:'hype-train',id:id+time,occurredAtMs:time,receivedAtMs:time},hypeTrain:{id,phase,level,total:100,progress:50,goal:200,expiresAtMs:time+10000}});
describe('persistent Hype Train',()=>{
 it('accepts progress without begin, updates in place, ignores stale/duplicate terminal updates and clears after end',()=>{
  vi.useFakeTimers();vi.setSystemTime(1000);
  const root=document.createElement('div'),w=createHypeTrainWidget(root,{enabled:true});
  try{
   expect(w.receive(train('a','progress',1000))).toBe(true);
   const card=root.querySelector('.overlay-hype-train-card')!;
   expect(card.textContent).toContain('Level 1');expect(card.querySelector('progress')?.value).toBe(50);
   expect(w.receive(train('a','progress',1001,2))).toBe(true);
   expect(root.querySelector('.overlay-hype-train-card')).toBe(card);
   expect(card.textContent).toContain('Level 2');
   expect(w.receive(train('a','progress',1000))).toBe(false);
   expect(w.receive(train('a','end',1002,3))).toBe(true);
   expect(card.textContent).toContain('Level 3');expect(card.querySelector('progress')).toBeNull();
   expect(w.receive(train('a','progress',1003))).toBe(false);
   vi.advanceTimersByTime(5000);expect(root.querySelector('.overlay-hype-train-card')).toBeNull();
   expect(w.receive(train('a','begin',7000))).toBe(false);
   expect(w.receive(train('b','begin',7000))).toBe(true);
  }finally{w.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
 });
 it('scopes by channel, expires on provider deadline, and preserves snapshots through visibility edits',()=>{
  vi.useFakeTimers();vi.setSystemTime(1000);
  const root=document.createElement('div'),w=createHypeTrainWidget(root,{enabled:false});
  try{
   w.receive(train('a','progress',1000));w.receive(train('a','progress',1000,2,'other'));
   expect(root.querySelectorAll('.overlay-hype-train-card')).toHaveLength(0);
   w.configure({enabled:true});expect(root.querySelectorAll('.overlay-hype-train-card')).toHaveLength(2);
   vi.advanceTimersByTime(10000);expect(root.querySelectorAll('.overlay-hype-train-card')).toHaveLength(0);
   expect(vi.getTimerCount()).toBe(0);
  }finally{w.dispose();vi.useRealTimers();}
 });
 it('shows unknown goal without fabricating a bar; bounds retained channels',()=>{
  vi.useFakeTimers();vi.setSystemTime(1000);
  const root=document.createElement('div'),w=createHypeTrainWidget(root,{enabled:true});
  try{
   const s=train('a','progress',1000);delete s.hypeTrain!.goal;w.receive(s);
   expect(root.querySelector('progress')).toBeNull();
   for(let i=0;i<20;i++)w.receive(train('x','progress',1000,1,'ch'+i));
   expect(root.querySelectorAll('.overlay-hype-train-card')).toHaveLength(4);
   expect(vi.getTimerCount()).toBe(1);
  }finally{w.dispose();vi.useRealTimers();}
 });
 it('renders actual reward name and input, and exposes safe template fields',()=>{
  const signal:SocialSignalV1={...train('r','begin',1000),event:{type:'reward-redemption',id:'r',occurredAtMs:1000,receivedAtMs:1000},actor:{platform:'twitch',username:'fox'},reward:{title:'Pick a song',cost:500,input:'Play jazz'}};
  const alert=formatSocialAlert(signal)!;
  expect(alert.message).toBe('fox redeemed Pick a song!');
  expect(alert.quote).toBe('Play jazz');
  expect(applyEventTemplate(alert,parseEventTemplates('reward-redemption message = {viewer}: {reward} ({cost})').rules).message).toBe('fox: Pick a song (500)');
 });
});
