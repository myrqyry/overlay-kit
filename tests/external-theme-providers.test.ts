import {expect,it} from 'vitest';
import {normalizeOptions,readOptions,writeOptions,optionsForEditor} from '../src/options';
import {BUILTIN_LOOK_KITS} from '../src/look-kits';
import {EXTERNAL_THEME_PROVIDERS,externalThemeProvider} from '../src/broadcast-frames';
it('exposes separately selectable pinned libraries in both frame dropdowns',()=>{
 for(const id of ['psone-css','98-css']){
  const provider=externalThemeProvider(id);
  expect(provider?.url).toMatch(/^https:\/\/raw\.githubusercontent\.com\/.+\/[0-9a-f]{40}\/.+\.css$/);
  expect(provider?.sha256).toMatch(/^[0-9a-f]{64}$/);
  expect(optionsForEditor('chat',false).find(d=>d.key==='chatFrame')?.choices?.some(c=>c.value===id)).toBe(true);
  const kit=BUILTIN_LOOK_KITS.find(k=>k.look.chat.chatFrame===id);
  expect(kit?.look.events.eventFrame).toBe(id);
  const opts=normalizeOptions({chatFrame:id,eventFrame:id});
  expect(readOptions('?'+writeOptions(opts,'chat'),'chat').chatFrame).toBe(id);
  expect(readOptions('?'+writeOptions(opts,'events'),'events').eventFrame).toBe(id);
 }
 expect(Object.keys(EXTERNAL_THEME_PROVIDERS)).toHaveLength(2);
 expect(externalThemeProvider('https://example.com/custom.css')).toBeUndefined();
 expect(normalizeOptions({chatFrame:'https://example.com/custom.css'}).chatFrame).toBe('original');
});
