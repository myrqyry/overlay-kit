import {describe,it,expect,vi} from 'vitest';
import type {SocialSignalV1,EngagementEvidence} from '@myrqyry/chatbus';
import {createEngagementWidget} from '../src/engagement-widget';
import {createEventQueue,formatSocialAlert} from '../src/events';
const base:SocialSignalV1={schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelId:'1',channelName:'garden',origin:'test'},event:{type:'donation',id:'d',occurredAtMs:1000,receivedAtMs:1000},actor:{platform:'twitch',username:'Fox'}};
describe('charity and reward presentation',()=>{
 it('shows exact amounts, no bar for incompatible currencies and resumes a stopped campaign',()=>{
  vi.useFakeTimers();vi.setSystemTime(1000);
  const root=document.createElement('div'),w=createEngagementWidget(root,{charity:true});
  const campaign:EngagementEvidence={kind:'charity',phase:'progress',id:'c',title:'Example',currentMoney:{value:12345,decimalPlaces:2,currency:'USD'},targetMoney:{value:1000,decimalPlaces:0,currency:'USD'}};
  const send=(engagement:EngagementEvidence,time:number)=>w.receive({...base,event:{...base.event,type:'charity',occurredAtMs:time},engagement});
  try{
   expect(send(campaign,1000)).toBe(true);
   const card=root.querySelector('[data-kind=charity]')!;
   expect(card.textContent).toContain('123.45 USD / 1000 USD');
   expect(card.querySelector('progress')?.value).toBeCloseTo(123.45);
   expect(send({...campaign,targetMoney:{value:1000,decimalPlaces:0,currency:'EUR'}},1001)).toBe(true);
   expect(card.querySelector('progress')).toBeNull();
   expect(send({...campaign,phase:'end'},1002)).toBe(true);
   expect(send(campaign,1003)).toBe(false);
   vi.advanceTimersByTime(5000);
   expect(root.querySelector('[data-kind=charity]')).toBeNull();
   expect(send({...campaign,phase:'begin'},6000)).toBe(true);
  }finally{w.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
 });
 it('distinguishes charity donations and automatic/power-up redemptions, with independent admission',()=>{
  const donation={...base,charityDonation:{name:'Example',campaignId:'c'},measurements:{amount:'12.34',currency:'USD'}};
  expect(formatSocialAlert(donation)).toMatchObject({title:'Charity donation',message:'Fox donated 12.34 USD to Example!'});
  const automatic:SocialSignalV1={...base,event:{...base.event,type:'reward-redemption'},reward:{kind:'automatic',type:'send_highlighted_message',cost:100}};
  expect(formatSocialAlert(automatic)?.message).toBe('Fox redeemed Highlighted message!');
  const power:SocialSignalV1={...automatic,reward:{kind:'power-up',type:'celebration'},measurements:{bits:150}};
  expect(formatSocialAlert(power)).toMatchObject({title:'Power-up',message:'Fox used Celebration (150 Bits)!'});
  const q=createEventQueue({enabled:{donation:false},charityDonations:true,automaticRewards:false,powerUps:false});
  expect(q.receive(donation)).toBe(true);expect(q.receive(automatic)).toBe(false);expect(q.receive(power)).toBe(false);q.dispose();
 });
});
