import {describe,it,expect,vi} from 'vitest';
import {createChatFeed} from '../src/views';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage} from '../src/chatbus';
const msg=(id:string,text='hello',user='alice',sourceId='twitch:room'):DisplayMessage=>({
 id,timestamp:1,sourceId,user:{name:user,username:user,badges:[]},parts:[{type:'text',text}]
});
describe('chat repeat presentation',()=>{
 it('defaults to uncompressed and exposes URL options',()=>{
  const root=document.createElement('div');const f=createChatFeed(root);
  f.receive(msg('1'));f.receive(msg('2'));expect(f.snapshot()).toHaveLength(2);f.dispose();
  const settings=normalizeOptions({repeatMode:'bump',repeatMatch:'normalized',repeatScope:'channel',repeatWindow:8});
  expect(readOptions('?'+writeOptions(settings,'chat'),'chat')).toMatchObject({repeatMode:'bump',repeatMatch:'normalized',repeatScope:'channel',repeatWindow:8});
 });
 it('keeps the same DOM row, counts and bumps to latest without changing other rows',()=>{
  const root=document.createElement('div');const f=createChatFeed(root,{repeatMode:'bump'});
  f.receive(msg('1'));const row=root.firstElementChild;
  f.receive(msg('2','other'));f.receive(msg('3'));
  expect(f.snapshot().map(x=>x.id)).toEqual(['2','1']);
  expect(root.lastElementChild).toBe(row);
  expect(row?.querySelector('.overlay-repeat-count')?.textContent).toBe('×2');
  expect(f.receive(msg('3'))).toBe(false);
  f.refreshAppearance();expect(row?.querySelector('.overlay-repeat-count')?.textContent).toBe('×2');
  f.dispose();
 });
 it('keeps the counter in its own bubble-level corner slot through appearance refresh',()=>{
  const root=document.createElement('div');const f=createChatFeed(root,{repeatMode:'count'});
  f.receive(msg('1'));f.receive(msg('2'));
  const row=root.firstElementChild!;
  const badge=row.querySelector('.overlay-repeat-count');
  expect(badge?.parentElement).toBe(row);
  expect(row.firstElementChild).toBe(badge);
  expect(row.querySelector('.overlay-message-body')?.textContent).toBe('hello');
  f.configure({nameplateStyle:'floating',textAlign:'right'});f.refreshAppearance();
  expect(row.firstElementChild?.className).toBe('overlay-repeat-count');
  f.configure({repeatShowCount:false});
  expect(row.querySelector('.overlay-repeat-count')).toBeNull();
  expect(row.hasAttribute('data-repeat-badge')).toBe(false);
  f.dispose();
 });
 it('escalates the combo badge without replacing the row or participant chips',()=>{
  const root=document.createElement('div');const f=createChatFeed(root,{repeatMode:'count',repeatScope:'channel'});
  try{
   const first=msg('1');first.user.color='#79dd99';f.receive(first);
   f.receive(msg('2','hello','bob'));
   const row=root.firstElementChild!,badge=row.querySelector<HTMLElement>('.overlay-repeat-count')!;
   const number=badge.querySelector('.overlay-repeat-number');
   expect(badge.dataset.repeatTier).toBe('base');
   expect(badge.style.getPropertyValue('--repeat-accent')).toBe('#79dd99');
   expect(number?.textContent).toBe('2');
   const body=row.querySelector('.overlay-message-content');
   for(let i=3;i<=25;i++){
    f.receive(msg(String(i)));
    if(i===5||i===10||i===25)expect(badge.dataset.repeatTier).toBe(i===5?'combo':i===10?'streak':'hype');
   }
   expect(badge.textContent).toBe('×25');
   expect(badge.querySelector('.overlay-repeat-number')).toBe(number);
   expect(row.querySelector('.overlay-message-content')).toBe(body);
   expect(badge.getAttribute('aria-label')).toBe('25 repeated messages from 2 chatters');
   f.configure({repeatShowCount:false});expect(root.querySelector('.overlay-repeat-count')).toBeNull();
   f.configure({repeatShowCount:true});expect(root.querySelector<HTMLElement>('.overlay-repeat-count')?.dataset.repeatTier).toBe('hype');
   expect(root.firstElementChild).toBe(row);
  }finally{f.dispose();}
 });
 it('counts in place, isolates room and sender, and handles member deletion',()=>{
  const root=document.createElement('div');const f=createChatFeed(root,{repeatMode:'count',deleteEffect:'none'});
  f.receive(msg('1'));f.receive(msg('2','other'));f.receive(msg('3'));
  f.receive(msg('4','hello','bob'));f.receive(msg('5','hello','alice','kick:room'));
  expect(f.snapshot().map(x=>x.id)).toEqual(['1','2','4','5']);
  f.removeMessage('3');expect(f.snapshot().map(x=>x.id)).toEqual(['2','4','5']);
  f.receive(msg('6'));expect(f.snapshot().map(x=>x.id)).toEqual(['2','4','5','6']);f.dispose();
 });
 it('collective mode exposes participants and honors moderation of a nonrepresentative sender',()=>{
  const root=document.createElement('div');const f=createChatFeed(root,{repeatMode:'count',repeatScope:'channel',deleteEffect:'none'});
  f.receive(msg('1'));f.receive(msg('2','hello','bob'));
  expect(root.querySelector('.overlay-repeat-count')?.textContent).toBe('×2');
  expect(root.querySelector('.overlay-repeat-count')?.getAttribute('aria-label')).toBe('2 repeated messages from 2 chatters');
  f.removeUser({username:'bob',sourceId:'twitch:room'});
  expect(f.snapshot()).toHaveLength(0);f.dispose();
 });
 it('refresh extends lifespan while count alone does not',()=>{
  vi.useFakeTimers();
  try{
   for(const repeatMode of ['count','refresh'] as const){
    const root=document.createElement('div');const f=createChatFeed(root,{repeatMode,ttlMs:100,exit:'none'});
    f.receive(msg('1'));vi.advanceTimersByTime(70);f.receive(msg('2'));vi.advanceTimersByTime(40);
    expect(f.snapshot()).toHaveLength(repeatMode==='refresh'?1:0);f.dispose();
   }
  }finally{vi.useRealTimers();}
 });
 it('normalizes plain text but preserves resolved emote identities and special messages',()=>{
  const root=document.createElement('div');const f=createChatFeed(root,{repeatMode:'count',repeatMatch:'normalized'});
  f.receive(msg('1','HELLO world'));f.receive(msg('2','hello  world'));
  const emote=(id:string,artId:string):DisplayMessage=>({...msg(id),parts:[{type:'emote',emote:{id:artId,code:'Kappa',url:'/assets/smile.svg',overlays:[],modifiers:[]}}]});
  f.receive(emote('3','emote-a'));f.receive(emote('4','emote-b'));f.receive(emote('5','emote-a'));
  f.receive({...msg('6','hello world'),traits:{customRewardId:'reward'}});
  expect(f.snapshot().map(x=>x.id)).toEqual(['1','3','4','6']);
  expect(root.querySelectorAll('.overlay-repeat-count')).toHaveLength(2);
  f.configure({repeatShowCount:false});expect(root.querySelectorAll('.overlay-repeat-count')).toHaveLength(0);
  f.configure({repeatShowCount:true});expect(root.querySelectorAll('.overlay-repeat-count')).toHaveLength(2);
  f.dispose();
 });
 it('starts a fresh row after eviction and keeps clear/dispose safe',()=>{
  const root=document.createElement('div');const f=createChatFeed(root,{repeatMode:'bump',maxActive:1});
  f.receive(msg('1'));f.receive(msg('2','other'));f.receive(msg('3'));
  expect(f.snapshot().map(x=>x.id)).toEqual(['3']);expect(root.querySelector('.overlay-repeat-count')).toBeNull();
  f.clear();f.receive(msg('4'));expect(f.snapshot().map(x=>x.id)).toEqual(['4']);f.dispose();
 });
});

describe('collective repeat name stacks',()=>{
 const names=(root:HTMLElement)=>Array.from(root.querySelectorAll('.overlay-repeat-names [data-repeat-username]'),n=>n.textContent);
 it('stacks distinct senders in arrival order without replacing message content or first name',()=>{
  const root=document.createElement('div');const f=createChatFeed(root,{repeatMode:'count',repeatScope:'channel'});
  try{
   f.receive(msg('1'));const row=root.firstElementChild!,body=row.querySelector('.overlay-message-content'),first=row.querySelector('[data-username]');
   f.receive({...msg('2','hello','bob'),user:{...msg('2','hello','bob').user,id:'b',color:'#ff8800'}});
   f.receive({...msg('3','hello','Bob'),user:{...msg('3','hello','Bob').user,id:'b'}});
   f.receive(msg('4','hello','carol'));
   expect(names(root)).toEqual(['bob','carol']);
   expect(row.querySelector('[data-repeat-username]')?.getAttribute('style')).toContain('rgb(255, 136, 0)');
   expect(row.querySelector('.overlay-message-header [data-username]')).toBe(first);
   expect(row.querySelector('.overlay-message-body > .overlay-repeat-names')).toBe(row.querySelector('.overlay-repeat-names'));
   expect(row.querySelector('.overlay-message-body')?.lastElementChild?.className).toBe('overlay-repeat-names');
   expect(row.querySelector('.overlay-message-content')).toBe(body);
   expect(f.snapshot()).toHaveLength(1);
   f.configure({repeatShowCount:false});expect(names(root)).toEqual(['bob','carol']);
   f.configure({repeatStackNames:false});expect(root.querySelector('.overlay-repeat-names')).toBeNull();expect(row.querySelector('[data-username]')).toBe(first);
   f.configure({repeatStackNames:true});expect(names(root)).toEqual(['bob','carol']);
   f.configure({nameplateStyle:'floating',showChannel:true});f.refreshAppearance();expect(names(root)).toEqual(['bob','carol']);
   f.configure({showNames:false});f.refreshAppearance();expect(names(root)).toEqual([]);
   f.configure({showNames:true});f.refreshAppearance();expect(names(root)).toEqual(['bob','carol']);
   f.removeUser({username:'bob',sourceId:'twitch:room'});expect(f.snapshot()).toHaveLength(0);
  }finally{f.dispose();}
 });
 it('bounds visible names independently of the counter, retaining overflow moderation',()=>{
  const root=document.createElement('div');const f=createChatFeed(root,{repeatMode:'count',repeatScope:'channel',repeatShowCount:false,deleteEffect:'none'});
  try{
   for(let i=0;i<8;i++)f.receive(msg(String(i),'hello','viewer'+i));
   expect(names(root)).toEqual(['viewer1','viewer2','viewer3','viewer4']);
   expect(root.querySelector('.overlay-repeat-more')?.textContent).toBe('+3 more');
   f.receive(msg('repeat','hello','viewer7'));expect(root.querySelector('.overlay-repeat-more')?.textContent).toBe('+3 more');
   f.configure({repeatNameLimit:2});expect(names(root)).toEqual(['viewer1','viewer2']);
   expect(root.querySelector('.overlay-repeat-more')?.textContent).toBe('+5 more');
   f.configure({repeatNameLimit:7});expect(names(root)).toEqual(['viewer1','viewer2','viewer3','viewer4','viewer5','viewer6','viewer7']);
   expect(root.querySelector('.overlay-repeat-more')).toBeNull();
   f.configure({showTimestamp:true});f.refreshAppearance();
   expect(root.querySelector('.overlay-message-body')?.lastElementChild?.className).toBe('overlay-repeat-names');
   f.configure({repeatNameLimit:1});
   expect(names(root)).toEqual(['viewer1']);
   f.removeUser({username:'viewer7',sourceId:'twitch:room'});expect(f.snapshot()).toHaveLength(0);
  }finally{f.dispose();}
 });
 it('keeps storage and visible names bounded at the maximum and removes an overflow sender',()=>{
  const root=document.createElement('div');const f=createChatFeed(root,{repeatMode:'count',repeatScope:'channel',repeatNameLimit:50,deleteEffect:'none'});
  try{
   for(let i=0;i<60;i++)f.receive(msg(String(i),'hello','viewer'+i));
   expect(names(root)).toHaveLength(50);
   expect(root.querySelector('.overlay-repeat-more')?.textContent).toBe('+9 more');
   f.configure({repeatNameLimit:1000});expect(names(root)).toHaveLength(50);
   f.configure({repeatNameLimit:2});expect(names(root)).toEqual(['viewer1','viewer2']);
   f.configure({repeatNameLimit:50});expect(names(root)).toHaveLength(50);
   f.removeMessage('59');expect(f.snapshot()).toHaveLength(0);
  }finally{f.dispose();}
 });
 it('preserves option through chat URLs',()=>{
  const settings=normalizeOptions({repeatScope:'channel',repeatStackNames:false,repeatNameLimit:50});
  expect(readOptions('?'+writeOptions(settings,'chat'),'chat')).toMatchObject({repeatStackNames:false,repeatNameLimit:50});
  expect(normalizeOptions({repeatNameLimit:1000}).repeatNameLimit).toBe(50);
  expect(normalizeOptions({repeatNameLimit:-1}).repeatNameLimit).toBe(1);
 });
});
