import {describe,it,expect} from 'vitest';
import {createEditorHistory} from '../src/editor-history';
describe('editor history',()=>{
 it('skips identical edits, restores snapshots and discards redo on a new edit',()=>{
  const h=createEditorHistory({font:20});
  expect(h.record({font:20})).toBe(false);
  expect(h.canUndo()).toBe(false);
  h.record({font:30});h.record({font:40});
  expect(h.undo()).toEqual({font:30});expect(h.undo()).toEqual({font:20});
  expect(h.undo()).toBeUndefined();expect(h.redo()).toEqual({font:30});
  h.record({font:35});expect(h.canRedo()).toBe(false);
  expect(h.undo()).toEqual({font:30});
 });
 it('bounds history and isolates mutable snapshots',()=>{
  const initial={font:20};const h=createEditorHistory(initial,2);initial.font=99;
  h.record({font:21});h.record({font:22});h.record({font:23});
  const restored=h.undo()!;restored.font=99;
  expect(h.undo()).toEqual({font:21});expect(h.undo()).toBeUndefined();
  expect(h.redo()).toEqual({font:22});
 });
});

describe('named grouped edits',()=>{
 it('groups rapid committed edits of the same slider without consuming history capacity',()=>{
  let now=0;
  const h=createEditorHistory({font:20,opacity:100},2,{now:()=>now});
  h.record({font:20,opacity:90},{label:'Opacity'});
  for(let font=21;font<=70;font++){
   now+=40;h.record({font,opacity:90},{label:'Font size',group:'font'});
  }
  expect(h.undoLabel()).toBe('Font size');
  expect(h.undo()).toEqual({font:20,opacity:90});
  expect(h.redoLabel()).toBe('Font size');
  expect(h.undoLabel()).toBe('Opacity');
  expect(h.undo()).toEqual({font:20,opacity:100});
  expect(h.redo()).toEqual({font:20,opacity:90});
  expect(h.redo()).toEqual({font:70,opacity:90});
 });
 it('separates keys, time gaps, explicit boundaries and navigation',()=>{
  let now=0;
  const h=createEditorHistory({font:20,opacity:100},50,{now:()=>now});
  const font=(n:number,o=100)=>h.record({font:n,opacity:o},{label:'Font size',group:'font'});
  font(21);now=401;font(22);
  now=410;h.record({font:22,opacity:90},{label:'Opacity',group:'opacity'});
  now=420;font(23,90);h.seal();now=430;font(24,90);
  expect(h.undo()).toEqual({font:23,opacity:90});
  expect(h.redo()).toEqual({font:24,opacity:90});
  now=440;font(25,90);
  expect(h.undo()).toEqual({font:24,opacity:90});
  expect(h.undo()).toEqual({font:23,opacity:90});
  expect(h.undo()).toEqual({font:22,opacity:90});
  expect(h.undo()).toEqual({font:22,opacity:100});
  expect(h.undo()).toEqual({font:21,opacity:100});
 });
 it('drops net-zero grouped edits and does not merge multi-option changes',()=>{
  let now=0;
  const h=createEditorHistory({font:20,opacity:100},50,{now:()=>now});
  h.record({font:21,opacity:100},{group:'font',label:'Font'});
  now=50;h.record({font:20,opacity:100},{group:'font',label:'Font'});
  expect(h.canUndo()).toBe(false);expect(h.undoLabel()).toBeUndefined();
  h.record({font:21,opacity:100},{group:'font',label:'Font'});
  now=100;h.record({font:22,opacity:90},{group:'font',label:'Preset'});
  expect(h.undoLabel()).toBe('Preset');
  expect(h.undo()).toEqual({font:21,opacity:100});
  expect(h.undo()).toEqual({font:20,opacity:100});
 });
 it('unchanged named action seals a group, and backwards clock does not merge',()=>{
  let now=100;
  const h=createEditorHistory({font:20},50,{now:()=>now});
  h.record({font:21},{group:'font',label:'Font'});
  h.record({font:21},{label:'Reset'});
  now=110;h.record({font:22},{group:'font',label:'Font'});
  now=90;h.record({font:23},{group:'font',label:'Font'});
  expect(h.undo()).toEqual({font:22});expect(h.undo()).toEqual({font:21});expect(h.undo()).toEqual({font:20});
 });
});
