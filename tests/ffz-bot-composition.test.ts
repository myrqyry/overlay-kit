// @vitest-environment jsdom
import {describe,it,expect} from 'vitest';
import {createChatMessageElement} from '../src/renderers';
import {createChatFeed} from '../src/views';
import {readOptions,writeOptions,normalizeOptions} from '../src/options';
import type {DisplayBadge,DisplayMessage} from '../src/chatbus';
const badge=(provider:string,id:string):DisplayBadge=>({provider,id,name:provider+' '+id,url:'https://example.net/'+provider+'/'+id});
const bot=badge('ffz','2'),mod=badge('twitch','moderator'),vip=badge('twitch','vip'),broadcaster=badge('twitch','broadcaster');
const msg=(badges:DisplayBadge[],platform='twitch'):DisplayMessage=>({id:'one',timestamp:1,platform,user:{name:'Viewer',badges},parts:[{type:'text',text:'hello'}]});
const pair=(root:HTMLElement)=>root.querySelector('.overlay-ffz-bot-pair');
const names=(root:ParentNode)=>Array.from(root.querySelectorAll<HTMLImageElement>('img.overlay-badge'),e=>e.alt);
describe('FFZ bot role composition',()=>{
 it('is an optional chat-only setting',()=>{
  expect(readOptions('', 'chat').ffzBotPair).toBe(false);
  const o=normalizeOptions({ffzBotPair:true});
  expect(readOptions('?'+writeOptions(o,'chat'),'chat').ffzBotPair).toBe(true);
  expect(writeOptions(o,'wall')).not.toContain('ffzBotPair');
  expect(pair(createChatMessageElement(msg([bot,mod])))).toBeNull();
 });
 it('pairs exactly one genuine bot badge with an existing native role and retains all originals',()=>{
  const row=createChatMessageElement(msg([bot,vip,mod,broadcaster]),{ffzBotPair:true});
  expect(names(pair(row)!)).toEqual(['twitch broadcaster','ffz 2']);
  expect(names(row).sort()).toEqual(['ffz 2','twitch broadcaster','twitch moderator','twitch vip']);
  for(const id of ['moderator','lead_moderator','vip']){
   expect(names(pair(createChatMessageElement(msg([bot,badge('twitch',id)]),{ffzBotPair:true}))!)).toEqual(['twitch '+id,'ffz 2']);
  }
 });
 it('honors visibility and never invents native roles or treats cosmetic labels as evidence',()=>{
  for(const badges of [[bot],[bot,badge('kick','moderator')],[badge('ffz','bot'),mod],[bot,badge('twitch','subscriber')]]){
   expect(pair(createChatMessageElement(msg(badges),{ffzBotPair:true}))).toBeNull();
  }
  for(const options of [{showRoleBadges:false},{showCosmeticBadges:false},{showBadges:false}]){
   expect(pair(createChatMessageElement(msg([bot,mod]),{ffzBotPair:true,...options}))).toBeNull();
  }
  expect(names(createChatMessageElement(msg([bot,mod]),{ffzBotPair:true,showCosmeticBadges:false}))).toEqual(['twitch moderator']);
  expect(names(createChatMessageElement(msg([bot,mod]),{ffzBotPair:true,showRoleBadges:false}))).toEqual(['ffz 2']);
 });
 it('dissolves the pair on a failed artwork load without hiding the other identity',()=>{
  for(const failed of ['ffz 2','twitch moderator']){
   const row=createChatMessageElement(msg([bot,mod]),{ffzBotPair:true});
   Array.from(pair(row)!.querySelectorAll('img')).find(img=>img.alt===failed)!.dispatchEvent(new Event('error'));
   expect(pair(row)).toBeNull();
   expect(names(row)).toEqual([failed==='ffz 2'?'twitch moderator':'ffz 2']);
  }
 });
 it('applies late badges and toggles without replacing the message or username',()=>{
  const root=document.createElement('div'),feed=createChatFeed(root,{enter:'none',ffzBotPair:true});
  try{
   feed.receive(msg([mod]));
   const row=root.querySelector<HTMLElement>('.overlay-chat-message')!;
   const body=row.querySelector('.overlay-message-content'),name=row.querySelector('[data-username]');
   expect(pair(row)).toBeNull();
   feed.updateBadges('one',[mod,bot]);expect(pair(row)).not.toBeNull();
   feed.configure({ffzBotPair:false});feed.refreshAppearance();expect(pair(row)).toBeNull();
   expect(names(row)).toEqual(['twitch moderator','ffz 2']);
   feed.configure({ffzBotPair:true});feed.refreshAppearance();expect(pair(row)).not.toBeNull();
   expect(row.querySelector('.overlay-message-content')).toBe(body);expect(row.querySelector('[data-username]')).toBe(name);
  }finally{feed.dispose();}
 });
});
