import {describe,it,expect} from 'vitest';
import {normalizeKickEvent,normalizeKickOfficialEvent,toSocialSignal} from '@myrqyry/chatbus';
import {formatSocialAlert,createEventQueue} from '../src/events';
import {applyEventTemplate,parseEventTemplates} from '../src/event-templates';
const context={id:'delivery',timestamp:1000,broadcasterId:'1'};
describe('Kick event presentation',()=>{
 it('displays gift counts from native browser notices',()=>{
  const event=normalizeKickEvent({type:'GiftedSubscriptions',data:{gifter_username:'fox',gifted_usernames:['a','b','c']}})!;
  expect(formatSocialAlert(toSocialSignal(event))?.message).toBe('fox gifted 3 subscriptions!');
 });
 it('renders Kick-specific gift units, name and quoted viewer message, not a donation or Bits',()=>{
  const event=normalizeKickOfficialEvent('kicks.gifted',{broadcaster:{user_id:1,channel_slug:'garden'},sender:{user_id:2,username:'fox'},gift:{amount:500,name:'Rage Quit',message:'hello'}},context)!;
  const signal=toSocialSignal(event);
  expect(formatSocialAlert(signal)).toMatchObject({title:'Kicks gift',message:'fox sent Rage Quit (500 Kicks)!',quote:'hello',values:{kicks:'500',gift:'Rage Quit'}});
  const alert=formatSocialAlert(signal)!;
  expect(applyEventTemplate(alert,parseEventTemplates('donation message = {viewer} sent {kicks} Kicks!').rules).message).toBe('fox sent 500 Kicks!');
  const q=createEventQueue({enabled:{donation:false}});try{expect(q.receive(signal)).toBe(false);}finally{q.dispose();}
 });
});
