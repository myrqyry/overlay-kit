import {describe,it,expect} from 'vitest';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {formatSocialAlert,createEventQueue} from '../src/events';
import {applyEventTemplate,parseEventTemplates} from '../src/event-templates';
import {parseTriggerRules} from '../src/overlay-triggers';
import {readOptions,writeOptions} from '../src/options';
const base:SocialSignalV1={schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden'},event:{type:'shoutout',id:'a',occurredAtMs:1000,receivedAtMs:1000}};
describe('broadcast notices',()=>{
 it('uses the other channel and direction, without describing the audience as a raid',()=>{
  const incoming={...base,shoutout:{direction:'received' as const,channelId:'1',channelName:'fox'},measurements:{count:43}};
  expect(formatSocialAlert(incoming)).toMatchObject({title:'Incoming shoutout',message:'fox gave the channel a shoutout!'});
  const outgoing={...incoming,shoutout:{...incoming.shoutout,direction:'sent' as const}};
  const alert=formatSocialAlert(outgoing)!;
  expect(alert).toMatchObject({title:'Outgoing shoutout',message:'Shoutout to fox!'});
  expect(applyEventTemplate(alert,parseEventTemplates('shoutout message = Visit {target}!').rules).message).toBe('Visit fox!');
 });
 it('shows reported ad duration and leaves missing evidence unknown',()=>{
  const ad:SocialSignalV1={...base,event:{...base.event,type:'ad-break'},adBreak:{durationSeconds:90,automatic:false}};
  expect(formatSocialAlert(ad)).toMatchObject({title:'Ad break started',message:'A 90-second ad break started.'});
  expect(formatSocialAlert({...ad,adBreak:{}})?.message).toBe('An ad break started.');
  const queue=createEventQueue({enabled:{'ad-break':false}});
  expect(queue.receive(ad)).toBe(false);
  expect(queue.receive({...base,shoutout:{direction:'received',channelId:'1',channelName:'fox'}})).toBe(true);
  queue.dispose();
 });
 it('supports explicit alert toggles and event trigger recipes',()=>{
  const options=readOptions('?eventShoutouts=1&eventAdBreaks=1','events');
  expect(options).toMatchObject({eventShoutouts:true,eventAdBreaks:true});
  expect(writeOptions(options,'events')).toContain('eventAdBreaks=1');
  expect(readOptions('','events')).toMatchObject({eventShoutouts:false,eventAdBreaks:false});
  expect(parseTriggerRules('shoutout -> pulse 5s\nad-break -> pulse 5s','chat').errors).toEqual([]);
 });
});
