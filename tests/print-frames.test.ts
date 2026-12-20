// @vitest-environment jsdom
import {describe,it,expect} from 'vitest';
import {BROADCAST_FRAME_CHOICES,applyBroadcastFrame,externalThemeProvider} from '../src/broadcast-frames';
import {readOptions,writeOptions,normalizeOptions,optionsForEditor} from '../src/options';

describe('local print frames',()=>{
 it('offers each printmaking family in Chat and Events with portable settings',()=>{
  for(const id of ['risograph','linocut','cyanotype','xerox','collage']){
   expect(BROADCAST_FRAME_CHOICES.some(c=>c.value===id)).toBe(true);
   const opts=normalizeOptions({chatFrame:id,eventFrame:id});
   expect(opts.chatFrame).toBe(id);expect(opts.eventFrame).toBe(id);
   expect(readOptions('?'+writeOptions(opts,'chat'),'chat').chatFrame).toBe(id);
   expect(readOptions('?'+writeOptions(opts,'events'),'events').eventFrame).toBe(id);
   expect(optionsForEditor('chat',false).find(o=>o.key==='chatFrame')?.choices?.some(c=>c.value===id)).toBe(true);
   expect(externalThemeProvider(id)).toBeUndefined();
  }
 });
 it('switches the existing frame attribute without adding elements or leaving stale decorations',()=>{
  const surface=document.createElement('div'),row=document.createElement('div');surface.append(row);
  for(const id of ['risograph','linocut','cyanotype','xerox','collage']){
   applyBroadcastFrame(surface,id);expect(surface.dataset.broadcastFrame).toBe(id);
   expect(surface.firstChild).toBe(row);expect(surface.childElementCount).toBe(1);
  }
  applyBroadcastFrame(surface,'original');expect(surface.dataset.broadcastFrame).toBeUndefined();
 });
});
