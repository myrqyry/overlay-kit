import {expect,it} from 'vitest';
import {COLORWAY_THEMES,COLORWAY_CHOICES,statusToneHint,findColorway} from '../src/colorway';
import {createChatMessageElement} from '../src/renderers';
import {createStreamStatusWidget} from '../src/stream-status';
import {createEngagementWidget} from '../src/engagement-widget';
import type {SocialSignalV1} from '@myrqyry/chatbus';
it('measures status tones against the actual palette background without claiming CVD certification',()=>{
 expect(statusToneHint({window:'#000000',dock:'#000000',success:'#ffffff',warning:'#777777',danger:'#333333'},true).separated).toBe(false);
 expect(statusToneHint({window:'#000000',dock:'#000000',success:'#ffffff',warning:'#b0b0b0',danger:'#606060'},true).separated).toBe(true);
 expect(statusToneHint({window:'#000000',dock:'#000000',success:'#ff0000',warning:'#ff0000',danger:'#ff0000'},true).separated).toBe(false);
 expect(statusToneHint({window:'#ffffff',dock:'#ffffff',success:'#00000000',warning:'#000000',danger:'#444444'},false).minBackgroundContrast).toBe(1);
 for(const theme of COLORWAY_THEMES){
  const hint=statusToneHint(theme.palette,theme.dark);
  expect(Number.isFinite(hint.minPairContrast)).toBe(true);
  expect(COLORWAY_CHOICES.find(c=>c.value===theme.id)?.label).toContain(hint.separated?'distinct status tones':'similar status tones');
 }
 expect(findColorway('EarthBound')?.name).toBe('EarthBound');
});
it('assigns a distinct pattern to each known opt-in platform stripe',()=>{
 const patterns=new Set<string>();
 for(const platform of ['twitch','kick','youtube','tiktok']){
  const row=createChatMessageElement({id:platform,timestamp:1,platform,user:{name:'Viewer',badges:[]},parts:[{type:'text',text:'hello'}]},{platformStripe:true,showPlatformBadges:false});
  const stripe=row.querySelector<HTMLElement>('.overlay-platform-stripe')!;
  expect(stripe.dataset.pattern).toBeTruthy();patterns.add(stripe.dataset.pattern!);
 }
 expect(patterns.size).toBe(4);
});
it('uses distinct stream shapes, retains readable labels and updates the existing card',()=>{
 const root=document.createElement('div'),widget=createStreamStatusWidget(root,{enabled:true});
 const signal=(live:boolean,time:number):SocialSignalV1=>({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'live'},event:{type:live?'stream-online':'stream-offline',occurredAtMs:time,receivedAtMs:time},stream:{live}});
 try{
  widget.receive(signal(true,1));
  const card=root.querySelector('.overlay-stream-card');
  const marker=()=>card?.querySelector('.overlay-stream-marker');
  expect(marker()?.getAttribute('data-shape')).toBe('circle');
  expect(marker()?.getAttribute('aria-hidden')).toBe('true');
  widget.receive(signal(false,2));
  expect(root.querySelector('.overlay-stream-card')).toBe(card);
  expect(marker()?.getAttribute('data-shape')).toBe('square');
  expect(card?.textContent).toContain('Offline');
 }finally{widget.dispose();}
});
it('marks only the resolved prediction winner with a non-color symbol and text',()=>{
 const root=document.createElement('div'),widget=createEngagementWidget(root,{prediction:true});
 try{
  widget.receive({schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelName:'garden',origin:'live'},event:{type:'prediction',occurredAtMs:1,receivedAtMs:1},engagement:{kind:'prediction',id:'p',phase:'end',status:'resolved',winnerId:'b',choices:[{id:'a',title:'No'},{id:'b',title:'Yes'}]}});
  const winner=root.querySelector('[data-winner=true]');
  expect(winner?.querySelector('.engagement-winner-mark')?.getAttribute('aria-hidden')).toBe('true');
  expect(winner?.textContent).toContain('Winner');
  expect(root.querySelectorAll('.engagement-winner-mark')).toHaveLength(1);
 }finally{widget.dispose();}
});
