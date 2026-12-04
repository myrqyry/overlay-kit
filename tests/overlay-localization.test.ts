import {expect,it,vi} from 'vitest';
import {formatChatTimestamp} from '../src/chat-time';
import {createChatFeed} from '../src/views';
import {formatSocialAlert,createEventOverlay} from '../src/events';
import {applyEventTemplate,parseEventTemplates} from '../src/event-templates';
import {sampleSocialSignal} from '../demo/sample-events';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
const raid=()=>({...sampleSocialSignal(1,'raid'),measurements:{count:2500},actor:{platform:'twitch' as const,username:'fox',displayName:'Fox'}});
it('formats explicit locale relative and clock time, preserving system default and clamping future timestamps',()=>{
 const t=new Date(2026,11,3,17,4,9).getTime();
 expect(formatChatTimestamp(t,'relative',t+61000,'ja')).toBe(new Intl.RelativeTimeFormat('ja',{numeric:'auto',style:'short'}).format(-1,'minute'));
 expect(formatChatTimestamp(t,'relative',t-1000,'es')).toBe(new Intl.RelativeTimeFormat('es',{numeric:'auto',style:'short'}).format(0,'second'));
 expect(formatChatTimestamp(t,'locale',t,'de')).toBe(new Date(t).toLocaleTimeString('de'));
 expect(formatChatTimestamp(t,'relative',t+61000,'system')).toBe('1m ago');
});
it('updates existing relative labels without rebuilding content or multiplying timers',()=>{
 vi.useFakeTimers();vi.setSystemTime(100000);
 const root=document.createElement('div'),feed=createChatFeed(root,{showTimestamp:true,timestampFormat:'relative',timestampLocale:'ja',ttlMs:60000});
 try{
  feed.receive({id:'one',timestamp:39000,user:{name:'Fox',badges:[]},parts:[{type:'text',text:'hello'}]});
  const content=root.querySelector('.overlay-message-content');
  expect(root.querySelector('time')?.textContent).toBe(new Intl.RelativeTimeFormat('ja',{numeric:'auto',style:'short'}).format(-1,'minute'));
  feed.configure({timestampLocale:'fr'});feed.refreshAppearance();
  expect(root.querySelector('.overlay-message-content')).toBe(content);
  vi.advanceTimersByTime(1000);
  expect(root.querySelector('time')?.textContent).toBe(new Intl.RelativeTimeFormat('fr',{numeric:'auto',style:'short'}).format(-1,'minute'));
 }finally{feed.dispose();expect(vi.getTimerCount()).toBe(0);vi.useRealTimers();}
});
it('localizes seven packs without mutating evidence, interpolates custom tokens once',()=>{
 const alert=formatSocialAlert(raid())!;
 expect(alert.thresholdCount).toBe(2500);expect(alert.values?.count).toBe('2500');
 for(const locale of ['en','es','ja','de','fr','pt-BR','ko'] as const){
  const out=applyEventTemplate(alert,[],locale);
  expect(out.message).toContain('Fox');expect(out.message).toContain(new Intl.NumberFormat(locale).format(2500));
 }
 expect(applyEventTemplate(alert,[],'ja').title).toBe('レイド');
 const custom=parseEventTemplates('raid title = Custom {viewer}\nraid message = {count} / {channel}').rules;
 expect(applyEventTemplate(alert,custom,'de')).toEqual({title:'Custom Fox',message:'2.500 / '+alert.values?.channel});
 expect(alert.values?.count).toBe('2500');
});
it('hot changes localization of shown and queued cards without changing dwell or canonical thresholds',()=>{
 vi.useFakeTimers();
 const root=document.createElement('div'),e=createEventOverlay(root,{durationMs:1000,exit:'none',audioEnabled:false,locale:'ja'});
 try{
  e.receive(raid());e.receive({...sampleSocialSignal(2,'cheer'),measurements:{bits:2500}});
  const card=root.querySelector('.overlay-event-alert');
  expect(root.querySelector('.overlay-event-heading')?.textContent).toBe('レイド');
  vi.advanceTimersByTime(500);e.configure({locale:'de'});
  expect(root.querySelector('.overlay-event-alert')).toBe(card);
  expect(root.querySelector('.overlay-event-message')?.textContent).toContain('2.500');
  vi.advanceTimersByTime(500);expect(e.snapshot()?.kind).toBe('cheer');expect(e.snapshot()?.thresholdCount).toBe(2500);
  expect(root.querySelector('.overlay-event-message')?.textContent).toContain('2.500');
 }finally{e.dispose();vi.useRealTimers();}
});
it('persists independent locale controls and rejects unknown locale values',()=>{
 const o=normalizeOptions({chatTimestampLocale:'ja',eventLocale:'de'});
 expect(readOptions(writeOptions(o,'chat'),'chat')).toMatchObject({chatTimestampLocale:'ja',eventLocale:'en'});
 expect(readOptions(writeOptions(o,'events'),'events')).toMatchObject({chatTimestampLocale:'system',eventLocale:'de'});
 expect(normalizeOptions({chatTimestampLocale:'x-invalid',eventLocale:'x-invalid'})).toMatchObject({chatTimestampLocale:'system',eventLocale:'en'});
});
it('keeps anonymous actors hidden and does not invent missing values or reinterpret money',()=>{
 const signal=sampleSocialSignal(3,'cheer');
 const alert=formatSocialAlert({...signal,actor:{platform:'twitch',username:'hidden-user',displayName:'Hidden Name'},cheer:{anonymous:true},measurements:{bits:2500}})!;
 expect(applyEventTemplate(alert,parseEventTemplates('cheer title = {viewer}').rules,'ja')).toMatchObject({title:'Bits チアー'});
 expect(applyEventTemplate(alert,[],'ja').message).not.toContain('Hidden Name');
 expect(alert.values?.viewer).toBeUndefined();
 const donation=formatSocialAlert({...sampleSocialSignal(4,'donation'),measurements:{amount:'10.005',currency:'USD'}})!;
 expect(applyEventTemplate(donation,[],'de').message).toContain('10.005 USD');
 const unknown=formatSocialAlert({...raid(),measurements:{}})!;
 expect(applyEventTemplate(unknown,[],'de').message).not.toMatch(/Zuschauer:|0/);
});
it('localizes aggregated gift notification counts and the largest reported batch separately',()=>{
 vi.useFakeTimers();vi.setSystemTime(1000);
 const root=document.createElement('div'),e=createEventOverlay(root,{durationMs:1000,exit:'none',audioEnabled:false,locale:'de',coalesceMs:2500});
 try{
  e.receive(raid());
  const gift={...sampleSocialSignal(5,'gift-subscription'),actor:{platform:'twitch' as const,username:'fox',displayName:'Fox'},source:{platform:'twitch' as const,channelId:'garden',origin:'live' as const},measurements:{count:2500}};
  e.receive(gift);e.receive({...gift,event:{...gift.event,id:'child'},measurements:{count:1}});
  vi.advanceTimersByTime(1000);
  expect(e.snapshot()?.thresholdCount).toBe(2500);expect(e.snapshot()?.values?.count).toBeUndefined();
  expect(root.querySelector('.overlay-event-heading')?.textContent).toBe('Geschenk-Meldungen');
  expect(root.querySelector('.overlay-event-message')?.textContent).toContain('Meldungen: 2');
  expect(root.querySelector('.overlay-event-message')?.textContent).toContain('Größte gemeldete Gruppe (Abos): 2.500');
 }finally{e.dispose();vi.useRealTimers();}
});
