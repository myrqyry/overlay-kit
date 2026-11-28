import {describe,it,expect} from 'vitest';
import {contrastRatio,readableIdentityColor} from '../src/chat-contrast';
import {createChatFeed} from '../src/views';
import {createChatMessageElement} from '../src/renderers';
import type {DisplayMessage} from '../src/chatbus';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';

const packet=(id:string,color:string,parts:DisplayMessage['parts']=[{type:'text',text:'שלום @viewer!'}]):DisplayMessage=>({id,timestamp:1,user:{name:id,username:id,color,badges:[]},parts});
const name=(root:HTMLElement)=>root.querySelector<HTMLElement>('.overlay-message-header [data-username]')!;
describe('identity contrast guard',()=>{
 it('meets 4.5:1 against opaque hex fills, keeps passing colors and rejects unsupported inputs',()=>{
  for(const [fg,bg] of [['#0000ff','#10121b'],['#ffff00','#f7eeda'],['#777','#808080'],['#111','#222']]){
   const result=readableIdentityColor(fg!,bg!);
   expect(contrastRatio(result!,bg!)).toBeGreaterThanOrEqual(4.5);
  }
  expect(readableIdentityColor('#ffffff','#000000')).toBe('#ffffff');
  expect(readableIdentityColor('#abcd','#fff')).toBeUndefined();
  expect(contrastRatio('#fff','#000')).toBe(21);
 });
 it('uses outline fallback for transparent and floating names, preserves paints, and restores original colors',()=>{
  const message=packet('viewer','#0000ff');
  const row=createChatMessageElement(message,{identityContrast:true,backgroundAlpha:0});
  expect(name(row).dataset.identityOutline).toBe('light');
  expect(name(row).style.color).toBe('rgb(0, 0, 255)');
  const floating=createChatMessageElement(message,{identityContrast:true,backgroundAlpha:100,nameplateStyle:'floating'});
  expect(name(floating).dataset.identityOutline).toBe('light');
  const painted=createChatMessageElement({...message,user:{...message.user,namePaint:{id:'paint',provider:'7tv',color:0xff123456}}},{identityContrast:true,backgroundAlpha:100});
  expect(name(painted).style.color).toBe('rgb(18, 52, 86)');
  expect(name(painted).dataset.identityOutline).toBeUndefined();
  const root=document.createElement('div');const feed=createChatFeed(root,{identityContrast:true,backgroundAlpha:100});
  try{
   feed.receive(message);const n=name(root);expect(n.style.color).not.toBe('rgb(0, 0, 255)');
   feed.configure({identityContrast:false});feed.refreshAppearance();
   expect(name(root)).toBe(n);expect(n.style.color).toBe('rgb(0, 0, 255)');
  }finally{feed.dispose();}
 });
 it('recolors late mentions against the receiving row background and restores original raw color',()=>{
  const root=document.createElement('div');const feed=createChatFeed(root,{identityContrast:true,backgroundAlpha:100});
  try{
   feed.receive(packet('writer','#fff',[{type:'mention',text:'@viewer',username:'viewer'}]));
   const mention=root.querySelector<HTMLElement>('[data-mention]')!;
   expect(mention.style.color).toBe('');
   feed.receive(packet('viewer','#0000ff'));
   expect(mention.style.color).not.toBe('rgb(0, 0, 255)');
   expect(mention.style.color).not.toBe('');
   feed.configure({backgroundAlpha:0});feed.refreshAppearance();
   expect(mention.style.color).toBe('rgb(0, 0, 255)');expect(mention.dataset.identityOutline).toBe('light');
   feed.configure({identityContrast:false});feed.refreshAppearance();
   expect(mention.style.color).toBe('rgb(0, 0, 255)');expect(mention.dataset.identityOutline).toBeUndefined();
  }finally{feed.dispose();}
 });
 it('adapts to active style changes even without a separate appearance refresh',()=>{
  const root=document.createElement('div');const feed=createChatFeed(root,{identityContrast:true,backgroundAlpha:100});
  try{
   feed.receive(packet('viewer','#0000ff'));const n=name(root);
   expect(n.dataset.identityOutline).toBeUndefined();
   feed.configure({stylePack:'phosphor'});
   expect(n.dataset.identityOutline).toBe('light');
   feed.configure({stylePack:'plain'});
   expect(n.dataset.identityOutline).toBeUndefined();
   expect(n.style.color).not.toBe('rgb(0, 0, 255)');
   feed.configure({messageBackground:'user-color'});feed.refreshAppearance();
   expect(n.style.color).not.toBe('rgb(0, 0, 255)');
   expect(n.dataset.identityOutline).toBeUndefined();
  }finally{feed.dispose();}
 });
 it('round trips the opt-in setting',()=>{
  expect(readOptions('?'+writeOptions(normalizeOptions({identityContrast:true}),'chat'),'chat').identityContrast).toBe(true);
  expect(normalizeOptions({}).identityContrast).toBe(false);
 });
});
describe('bidirectional isolation',()=>{
 it('isolates identity, mentions, content, links and timestamps independently',()=>{
  const row=createChatMessageElement({...packet('עברית','#fff',[{type:'text',text:'שלום '},{type:'mention',text:'@موس',username:'موس'},{type:'text',text:' https://example.com/hello'}]),reply:{parentDisplayName:'موس',parentMessageBody:'שלום'}},{showTimestamp:true,showReplies:true});
  expect(name(row).dir).toBe('auto');
  expect(row.querySelector<HTMLElement>('.overlay-message-content')!.dir).toBe('auto');
  expect(row.querySelector<HTMLElement>('[data-mention]')!.dir).toBe('auto');
  expect(row.querySelector<HTMLElement>('[data-overlay-link]')!.dir).toBe('ltr');
  expect(row.querySelector<HTMLElement>('time')!.dir).toBe('auto');
 });
});
