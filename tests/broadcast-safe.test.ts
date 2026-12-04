import {expect,it} from 'vitest';
import {normalizeOptions,readOptions,writeOptions,optionsForEditor} from '../src/options';
import {broadcastInsets,applyBroadcastInsets,sourceBroadcastInsets} from '../src/broadcast-safe';
it('resolves action/title safe margins and bounded additional bottom clearance',()=>{
 expect(broadcastInsets('off',0)).toEqual({top:0,right:0,bottom:0,left:0});
 expect(broadcastInsets('action',12)).toEqual({top:5,right:5,bottom:17,left:5});
 expect(broadcastInsets('title',80)).toEqual({top:10,right:10,bottom:40,left:10});
 expect(broadcastInsets('bad',NaN)).toEqual({top:0,right:0,bottom:0,left:0});
});
it('round trips independent presets and offsets for each view',()=>{
 const value=normalizeOptions({chatBroadcastSafe:'title',chatBottomClearance:12,wallBroadcastSafe:'action',wallBottomClearance:99,avatarBroadcastSafe:'action',avatarBottomClearance:3,eventBroadcastSafe:'off',eventBottomClearance:8});
 for(const [view,prefix] of [['chat','chat'],['wall','wall'],['avatars','avatar'],['events','event']] as const){
  const parsed=readOptions(writeOptions(value,view),view);
  expect(sourceBroadcastInsets(parsed,view)).toEqual(sourceBroadcastInsets(value,view));
  expect(optionsForEditor(view,false).some(d=>d.key===prefix+'BroadcastSafe')).toBe(true);
 }
 expect(readOptions(writeOptions(value,'wall'),'wall').chatBroadcastSafe).toBe('off');
 expect(value.wallBottomClearance).toBe(30);
});
it('updates shared root and trigger layout variables and restores defaults on disable',()=>{
 const body=document.createElement('div');
 applyBroadcastInsets(body,broadcastInsets('title',15));
 expect(body.dataset.broadcastSafe).toBe('true');
 expect(body.style.getPropertyValue('--broadcast-safe-top')).toBe('10%');
 expect(body.style.getPropertyValue('--broadcast-safe-bottom')).toBe('25%');
 expect(body.style.getPropertyValue('--broadcast-safe-height')).toBe('65dvh');
 applyBroadcastInsets(body,broadcastInsets('off',0));
 expect(body.dataset.broadcastSafe).toBeUndefined();
 expect(body.style.getPropertyValue('--broadcast-safe-bottom')).toBe('');
 expect(body.style.getPropertyValue('--broadcast-safe-height')).toBe('');
});
