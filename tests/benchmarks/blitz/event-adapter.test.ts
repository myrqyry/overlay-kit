import {describe,it,expect} from 'vitest';
import {fromChatbus} from '../../../src/chatbus';
import {projectChatterinoEvent} from '../../../src/chatterino-source';
import {createNativeEventAdapter} from './event-adapter';
const a='twitch:room',b='kick:room';
const row=(scope:string,id:string,user='viewer')=>({...fromChatbus({id:scope+':'+id,timestamp:1,user:{id:user,username:user},fragments:[{type:'text',text:id}]}),sourceId:scope});
const setup=()=>{const frames:{revision:number;html:string;ids:string[]}[]=[];const adapter=createNativeEventAdapter([a,b],f=>frames.push(f));return {adapter,frames,last:()=>frames.at(-1)!};};
describe('native normalized event adapter',()=>{
 it('isolates same provider message IDs and scoped moderation using the existing projection',()=>{
  const {adapter,last}=setup();const stream=adapter.open();
  const event=projectChatterinoEvent(JSON.stringify({type:'message',platform:'twitch',channelName:'room',timestamp:1,origin:'live',message:{id:'same',platform:'twitch',channelName:'room',timestamp:1,user:{platform:'twitch',username:'viewer'},text:'hello',fragments:[{type:'text',text:'hello'}]}}),{platform:'twitch',channel:'room'})?.event;
  expect(event).toBeTruthy();stream(event!);stream({type:'message',message:row(b,'same')});expect(last().ids).toEqual([a+':same',b+':same']);
  const deletion=projectChatterinoEvent(JSON.stringify({type:'message-delete',platform:'twitch',channelName:'room',timestamp:2,origin:'live',data:{messageId:'same'}}),{platform:'twitch',channel:'room'})?.event;
  stream(deletion!);expect(last().ids).toEqual([b+':same']);
  stream({type:'identity',messageId:a+':same',badges:[{name:'late'}]});expect(last().ids).toEqual([b+':same']);
  stream({type:'user-clear',sourceId:a,username:'viewer'});expect(last().ids).toEqual([b+':same']);
  stream({type:'clear',sourceId:b});expect(last().ids).toEqual([]);
 });
 it('rejects stale epoch callbacks, replay after a live boundary, and cross-scope IDs',()=>{
  const {adapter,last,frames}=setup();const old=adapter.open();old({type:'message',message:row(a,'old'),replay:true});const current=adapter.open();expect(last().ids).toEqual([]);
  old({type:'message',message:row(a,'late')});current({type:'message',message:{...row(a,'wrong'),sourceId:b}});expect(last().ids).toEqual([]);
  current({type:'message',message:row(a,'fresh'),replay:true});current({type:'clear',sourceId:a});const rev=last().revision;
  current({type:'message',message:row(a,'replayed'),replay:true});expect(last().revision).toBe(rev);
  current({type:'message',message:row(b,'other'),replay:true});expect(last().ids).toEqual([b+':other']);
  current({type:'message',message:row(a,'new')});expect(last().ids).toEqual([b+':other',a+':new']);
  adapter.dispose();expect(last().ids).toEqual([]);const count=frames.length;current({type:'message',message:row(a,'late')});expect(frames.length).toBe(count);
 });
 it('bounds retained rows and emitted bytes, does not publish unchanged visible state',()=>{
  const {adapter,last,frames}=setup();const stream=adapter.open();for(let i=0;i<20;i++)stream({type:'message',message:row(a,String(i))});
  expect(last().ids).toEqual(['16','17','18','19'].map(id=>a+':'+id));const count=frames.length;
  stream({type:'message',message:row(a,'19')});stream({type:'delete',messageId:a+':missing'});expect(frames.length).toBe(count);
  const huge=row(a,'huge');huge.parts=Array.from({length:8},()=>({type:'text' as const,text:'&'.repeat(512)}));stream({type:'message',message:huge});expect(last().ids).not.toContain(a+':huge');expect(Buffer.byteLength(last().html)).toBeLessThanOrEqual(65536);
  expect(frames.map(f=>f.revision)).toEqual(frames.map((_,i)=>i+1));
 });
});

describe('rolling presentation moderation fence',()=>{
 it('marks only new live admissions as ordinary and fences a deleted evicted row even when HTML is unchanged',()=>{
  const frames:import('./event-adapter').NativeSnapshot[]=[];
  const adapter=createNativeEventAdapter([a],f=>frames.push(f),undefined,undefined,true);
  const stream=adapter.open();
  stream({type:'message',message:row(a,'first'),replay:true});
  expect(frames.at(-1)?.ordinary).not.toBe(true);
  for(let i=0;i<5;i++)stream({type:'message',message:row(a,'n'+i)});
  expect(frames.at(-1)?.ordinary).toBe(true);
  expect(frames.at(-1)?.ids).not.toContain(a+':first');
  const old=frames.at(-1)!;
  stream({type:'delete',messageId:a+':first'});
  expect(frames.at(-1)?.fence).toBe(true);
  expect(frames.at(-1)?.revision).toBe(old.revision+1);
  expect(frames.at(-1)?.html).toBe(old.html);
  stream({type:'message',message:{...row(a,'n4'),parts:[{type:'text',text:'edited'}]}});
  expect(frames.at(-1)?.ordinary).not.toBe(true);
  stream({type:'user-clear',sourceId:a,username:'nobody'});
  expect(frames.at(-1)?.fence).toBe(true);
  const count=frames.length;
  stream({type:'delete',messageId:b+':first'});expect(frames.length).toBe(count);
 });
});
