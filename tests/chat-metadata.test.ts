import {describe,it,expect,vi} from 'vitest';
import {createChatMessageElement} from '../src/renderers';
import {createChatFeed} from '../src/views';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage} from '../src/chatbus';

const message:DisplayMessage={
 id:'rich',timestamp:1,user:{name:'Viewer',username:'viewer',badges:[]},
 reply:{parentDisplayName:'<img src=x>',parentMessageBody:'<script>alert(1)</script> '+ '🌱'.repeat(100)},
 traits:{firstMessage:true,highlighted:true,messageType:'action',customRewardId:'private-id'},
 parts:[{type:'text',text:'hello '},{type:'emote',bits:100,emote:{id:'cheer',code:'Cheer100',url:'/cheer.png',provider:'twitch-cheer',overlays:[],modifiers:[]}}],
};
describe('optional chat metadata',()=>{
 it('keeps default presentation unchanged and displays safe bounded metadata when opted in',()=>{
  const plain=createChatMessageElement(message);
  expect(plain.querySelector('.overlay-chat-metadata')).toBeNull();
  expect(plain.querySelector('.overlay-cheer-bits')).toBeNull();
  expect(plain.dataset.chatAction).toBeUndefined();
  const row=createChatMessageElement(message,{showReplies:true,showMessageTraits:true,showCheerBits:true,letterEnter:'typewriter'});
  const reply=row.querySelector('.overlay-reply-context')!;
  expect(reply.textContent).toContain('<img src=x>');
  expect(reply.textContent).toContain('<script>');
  expect(reply.querySelector('script,img')).toBeNull();
  expect(Array.from(reply.textContent!).length).toBeLessThan(150);
  expect(row.querySelector('[data-trait=first]')?.textContent).toBe('First chat');
  expect(row.querySelector('[data-trait=highlighted]')?.textContent).toBe('Highlighted');
  expect(row.querySelector('[data-trait=reward]')?.textContent).toBe('Reward');
  expect(row.textContent).not.toContain('private-id');
  expect(row.dataset.chatAction).toBe('true');
  expect(row.querySelector('.overlay-cheer-bits')?.textContent).toBe('100');
  expect(row.querySelector('.overlay-cheer-bits .overlay-letter')).toBeNull();
 });
 it('hot updates metadata without replacing content or artwork, and removes it on toggle off',()=>{
  const root=document.createElement('div');
  const feed=createChatFeed(root,{enter:'none'});
  feed.receive(message);
  const row=root.querySelector<HTMLElement>('[data-message-id=rich]')!;
  const content=row.querySelector('.overlay-message-content'),art=row.querySelector('.overlay-emote');
  feed.configure({showReplies:true,showMessageTraits:true,showCheerBits:true});feed.refreshAppearance();
  expect(row.querySelector('.overlay-message-content')).toBe(content);
  expect(row.querySelector('.overlay-emote')).toBe(art);
  expect(row.querySelector('.overlay-reply-context')).not.toBeNull();
  expect(row.querySelector('.overlay-cheer-bits')).not.toBeNull();
  feed.configure({showReplies:false,showMessageTraits:false,showCheerBits:false});feed.refreshAppearance();
  expect(row.querySelector('.overlay-chat-metadata')).toBeNull();
  expect(row.querySelector('.overlay-cheer-bits')).toBeNull();
  expect(row.dataset.chatAction).toBeUndefined();
  expect(row.querySelector('.overlay-message-content')).toBe(content);
  feed.dispose();
 });
 it('retains the active typewriter caret and its progress across metadata edits',()=>{
  vi.useFakeTimers();
  const root=document.createElement('div');
  const feed=createChatFeed(root,{letterEnter:'typewriter',letterEnterMs:1200,ttlMs:60000});
  try{
   feed.receive({...message,parts:[{type:'text',text:'This message has plenty of time to continue typing through a metadata edit.'},message.parts[1]!]});
   const row=root.querySelector<HTMLElement>('[data-message-id=rich]')!;
   const caret=row.querySelector('.overlay-typewriter-caret')!;
   expect(caret).not.toBeNull();
   vi.advanceTimersByTime(200);
   const position=caret.previousElementSibling;
   feed.configure({showReplies:true,showMessageTraits:true,showCheerBits:true});feed.refreshAppearance();
   expect(row.querySelector('.overlay-typewriter-caret')).toBe(caret);
   expect(caret.previousElementSibling).toBe(position);
   vi.advanceTimersByTime(300);
   expect(caret.previousElementSibling).not.toBe(position);
  }finally{feed.dispose();vi.useRealTimers();}
 });
 it('keeps action messages distinct from ordinary repeated text',()=>{
  const root=document.createElement('div');const feed=createChatFeed(root,{repeatMode:'count'});
  const plain={...message,reply:undefined,traits:undefined,parts:[{type:'text' as const,text:'hello'}]};
  try{
   feed.receive(plain);feed.receive({...plain,id:'action',traits:{messageType:'action'}});
   expect(feed.snapshot()).toHaveLength(2);
  }finally{feed.dispose();}
 });
 it('ignores invalid bits, missing reply text and empty trait values',()=>{
  const row=createChatMessageElement({...message,reply:{parentMessageId:'id'},traits:{customRewardId:''},parts:[{...message.parts[1]!,bits:-1} as DisplayMessage['parts'][number]]},{showReplies:true,showMessageTraits:true,showCheerBits:true});
  expect(row.querySelector('.overlay-chat-metadata')).toBeNull();
  expect(row.querySelector('.overlay-cheer-bits')).toBeNull();
 });
 it('round-trips independently on chat URLs and retains opt-in defaults',()=>{
  const opts=normalizeOptions({showReplies:true,showMessageTraits:true,showCheerBits:true});
  expect(readOptions('?'+writeOptions(opts,'chat'),'chat')).toMatchObject({showReplies:true,showMessageTraits:true,showCheerBits:true});
  expect(readOptions('?'+writeOptions(opts,'wall'),'wall')).toMatchObject({showReplies:false,showMessageTraits:false,showCheerBits:false});
 });
});
