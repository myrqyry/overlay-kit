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
