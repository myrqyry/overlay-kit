import {expect,it} from 'vitest';
import {createChatFeed} from '../src/views';
import type {DisplayMessage} from '../src/chatbus';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
const message=(id:string,patch:Partial<DisplayMessage>={}):DisplayMessage=>({
 id,timestamp:1,platform:'twitch',channelName:'garden',sourceId:'twitch:garden',
 user:{name:'Fox',username:'fox',id:'fox',badges:[]},parts:[{type:'text',text:id}],...patch,
});
it('samples ordinary traffic at the configured pace without a stale backlog',()=>{
 let now=0;const root=document.createElement('div');
 const feed=createChatFeed(root,{pacingRate:4,pacingNow:()=>now,maxActive:30,ttlMs:60000,enter:'none'});
 try{
  expect(feed.receive(message('first'))).toBe(true);
  for(let i=1;i<250;i++){now=i;expect(feed.receive(message('burst'+i))).toBe(false);}
  now=250;expect(feed.receive(message('next'))).toBe(true);
  now=10000;expect(feed.receive(message('idle'))).toBe(true);
  expect(feed.snapshot().map(row=>row.id)).toEqual(['first','next','idle']);
  expect(root.querySelectorAll('[data-message-id]').length).toBe(3);
 }finally{feed.dispose();}
});
it('replies, broadcaster mentions, highlights, rewards, moderators and paid cheers bypass the ordinary quota',()=>{
 let now=0;const root=document.createElement('div');
 const feed=createChatFeed(root,{pacingRate:2,pacingNow:()=>now,maxActive:30,ttlMs:60000,enter:'none'});
 try{
  feed.receive(message('first'));
  const priority=[
   message('reply',{reply:{parentMessageId:'first'}}),
   message('mention',{parts:[{type:'mention',text:'@Garden',username:'Garden'}]}),
   message('plain-mention',{parts:[{type:'text',text:'hey @garden!'}]}),
   message('highlight',{traits:{highlighted:true}}),
   message('reward',{traits:{customRewardId:'reward'}}),
   message('mod',{user:{...message('x').user,roles:['moderator']}}),
   message('owner',{user:{...message('x').user,roles:['owner']}}),
   message('cheer',{parts:[{type:'emote',bits:100,emote:{id:'cheer',code:'Cheer100',url:'/cheer.svg',overlays:[],modifiers:[]}}]}),
  ];
  for(const item of priority)expect(feed.receive(item)).toBe(true);
  expect(feed.receive(message('not-mention',{parts:[{type:'text',text:'@garden_other'}]}))).toBe(false);
  expect(feed.receive(message('other-mention',{parts:[{type:'mention',text:'@other',username:'other'}]}))).toBe(false);
  now=500;expect(feed.receive(message('next'))).toBe(true);
  expect(feed.snapshot()).toHaveLength(10);
 }finally{feed.dispose();}
});
it('moderation remains immediate and sampled messages cannot appear later',()=>{
 let now=0;const root=document.createElement('div');document.body.append(root);
 const feed=createChatFeed(root,{pacingRate:1,pacingNow:()=>now,deleteEffect:'none',ttlMs:60000,enter:'none'});
 try{
  feed.receive(message('first'));expect(feed.receive(message('sampled'))).toBe(false);
  feed.removeMessage('first');feed.removeMessage('sampled');
  expect(root.querySelectorAll('[data-message-id]').length).toBe(0);
  now=1000;feed.receive(message('new'));feed.removeUser({sourceId:'twitch:garden',userId:'fox'});
  expect(feed.snapshot()).toHaveLength(0);
  now=2000;feed.receive(message('source'));feed.removeSource('twitch:garden');
  expect(feed.snapshot()).toHaveLength(0);
  feed.clear();expect(feed.receive(message('after-clear'))).toBe(true);
  expect(feed.snapshot().map(row=>row.id)).toEqual(['after-clear']);
 }finally{feed.dispose();root.remove();}
});
it('preserves legacy defaults, supports runtime configuration and scopes the URL to Chat',()=>{
 let now=0;const root=document.createElement('div');const feed=createChatFeed(root,{pacingNow:()=>now});
 try{
  expect(feed.receive(message('one'))).toBe(true);expect(feed.receive(message('two'))).toBe(true);
  feed.configure({pacingRate:2});expect(feed.receive(message('three'))).toBe(true);expect(feed.receive(message('four'))).toBe(false);
  feed.configure({fontSize:35});expect(feed.receive(message('five'))).toBe(false);
  feed.configure({pacingRate:0});expect(feed.receive(message('six'))).toBe(true);
  expect(normalizeOptions({}).chatPacingRate).toBe(0);
  const options=normalizeOptions({chatPacingRate:4});
  expect(readOptions(writeOptions(options,'chat'),'chat').chatPacingRate).toBe(4);
  expect(readOptions(writeOptions(options,'wall'),'wall').chatPacingRate).toBe(0);
 }finally{feed.dispose();}
});
