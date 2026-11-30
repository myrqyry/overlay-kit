// @vitest-environment jsdom
import {describe,it,expect} from 'vitest';
import {createChatMessageElement} from '../src/renderers';
import {createChatFeed} from '../src/views';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage,DisplayBadge} from '../src/chatbus';
const badge=(provider:string,id:string):DisplayBadge=>({provider,id,name:id,url:'/fixture.svg'});
const input=[badge('7tv','cosmetic'),badge('kick','verified'),badge('kick-user','viewer-avatar'),badge('kick','subscriber'),badge('kick','moderator'),badge('kick-source','source-avatar'),badge('kick','sub_gifter'),badge('ffz','bot'),badge('chatterino','supporter')];
const msg=(platform='kick'):DisplayMessage=>({id:'one',timestamp:1,platform,user:{name:'Viewer',badges:input},parts:[{type:'text',text:'hello'}]});
const names=(root:HTMLElement)=>Array.from(root.querySelectorAll<HTMLImageElement>('[data-badge-container] img'),e=>e.alt);
const marker=(root:HTMLElement)=>root.querySelector<HTMLElement>('.overlay-platform-stripe');
describe('optional platform presentation',()=>{
 it('defaults to provider order, validates options, and scopes URLs to chat',()=>{
  const o=normalizeOptions({badgeOrder:'grouped',platformStripe:true});
  expect(readOptions('?'+writeOptions(o,'chat'),'chat')).toMatchObject({badgeOrder:'grouped',platformStripe:true});
  expect(readOptions('?badgeOrder=invalid&platformStripe=0','chat')).toMatchObject({badgeOrder:'provider',platformStripe:false});
  expect(writeOptions(o,'wall')).not.toMatch(/badgeOrder|platformStripe/);
  expect(names(createChatMessageElement(msg()))).toEqual(input.map(b=>b.name));
 });
 it('groups source and viewer portraits, roles, subs, gifts, cosmetics without mutating metadata',()=>{
  const row=createChatMessageElement(msg(),{badgeOrder:'grouped'});
  expect(names(row)).toEqual(['source-avatar','viewer-avatar','moderator','verified','subscriber','sub_gifter','cosmetic','bot','supporter']);
  expect(input.map(b=>b.name)).toEqual(['cosmetic','verified','viewer-avatar','subscriber','moderator','source-avatar','sub_gifter','bot','supporter']);
  const filtered=createChatMessageElement(msg(),{badgeOrder:'grouped',showViewerBadges:false,showCosmeticBadges:false});
  expect(names(filtered)).toEqual(['source-avatar','moderator','verified','subscriber','sub_gifter']);
 });
 it('renders a provider-colored independent stripe only when enabled and known',()=>{
  expect(marker(createChatMessageElement(msg()))).toBeNull();
  for(const platform of ['kick','twitch','youtube','tiktok']){
   const row=createChatMessageElement(msg(platform),{platformStripe:true,showPlatformBadges:false,showBadges:false});
   expect(marker(row)?.dataset.platform).toBe(platform);
   expect(marker(row)?.getAttribute('aria-label')).toBeTruthy();
   expect(row.querySelector('.overlay-service-badge')).toBeNull();
  }
  expect(marker(createChatMessageElement(msg('unknown'),{platformStripe:true}))).toBeNull();
 });
 it('updates existing rows and late badge updates without replacing content or name',()=>{
  const root=document.createElement('div');const feed=createChatFeed(root,{enter:'none',repeatMode:'off'});
  try{
   feed.receive(msg());const row=root.querySelector<HTMLElement>('.overlay-chat-message')!;
   const content=row.querySelector('.overlay-message-content'),name=row.querySelector('[data-username]');
   feed.configure({badgeOrder:'grouped',platformStripe:true});feed.refreshAppearance();
   expect(marker(row)?.dataset.platform).toBe('kick');
   expect(names(row)[0]).toBe('source-avatar');
   feed.updateBadges('one',[badge('ffz','cosmetic'),badge('kick','moderator')]);
   expect(names(row)).toEqual(['moderator','cosmetic']);
   feed.configure({badgeOrder:'provider',platformStripe:false});feed.refreshAppearance();
   expect(names(row)).toEqual(['cosmetic','moderator']);expect(marker(row)).toBeNull();
   expect(row.querySelector('.overlay-message-content')).toBe(content);expect(row.querySelector('[data-username]')).toBe(name);
  }finally{feed.dispose();}
 });
});
