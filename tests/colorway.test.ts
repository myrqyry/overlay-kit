import {describe,it,expect} from 'vitest';
import {COLORWAY_THEMES,findColorway,applyColorway,themeContrast} from '../src/colorway';
import {readOptions,writeOptions,resolveOverlayPalette,DEFAULT_OPTIONS} from '../src/options';
import {restoreSeparateSettings} from '../src/editor-settings';
describe('Colorway shared palette contract',()=>{
 it('includes the full pinned corpus with actual active light palette and aliases',()=>{
  expect(COLORWAY_THEMES.length).toBeGreaterThanOrEqual(166);
  expect(findColorway('EarthBound')?.palette.primary).toBe('#25ff81');
  expect(findColorway('CatppuccinLatte-Green')).toMatchObject({dark:false,palette:{warning:'#784c10'}});
  expect(findColorway('not-a-theme')).toBeUndefined();
  expect(findColorway('Cursor')?.palette.muted).toBe('#e4e4e45e');
  expect(COLORWAY_THEMES.every(t=>Object.values(t.palette).every(c=>/^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(c)))).toBe(true);
 });
 it('applies real roles, makes controls legible and removes only its own variables',()=>{
  const el=document.createElement('div');el.style.setProperty('--unrelated','yes');
  const light=applyColorway(el,'CatppuccinLatte-Green');
  expect(el.dataset.colorway).toBe('CatppuccinLatte-Green');
  expect(el.style.getPropertyValue('--cw-primary')).toBe('#40a02b');
  expect(el.style.getPropertyValue('--cw-window')).toBe('#eff1f5');
  expect(themeContrast(el.style.getPropertyValue('--cw-readable-accent'), '#eff1f5')).toBeGreaterThanOrEqual(4.5);
  light.dispose();expect(el.dataset.colorway).toBeUndefined();expect(el.style.getPropertyValue('--cw-primary')).toBe('');
  expect(el.style.getPropertyValue('--unrelated')).toBe('yes');
 });
 it('derives readable text on the actual window, dock, input, button and selected surfaces across the full corpus',()=>{
  const el=document.createElement('div');
  const roles=[['readable-text','window'],['readable-muted','window'],['readable-accent','window'],['surface-text','dock'],['surface-muted','dock'],['surface-accent','dock'],['input-text','input'],['button-text','button'],['button-hover-text','button-hover'],['on-accent','primary'],['on-selected','selected']] as const;
  for(const theme of COLORWAY_THEMES){
   const h=applyColorway(el,theme.id);
   for(const [fg,bg] of roles)expect(themeContrast(el.style.getPropertyValue('--cw-'+fg),el.style.getPropertyValue('--cw-'+bg)),theme.id+' '+fg).toBeGreaterThanOrEqual(4.5);
   h.dispose();
  }
 });
 it('persists per-view palettes without changing other views or accepting arbitrary colors',()=>{
  const v=readOptions('?chatPalette=EarthBound&eventPalette=CatppuccinLatte-Green&wallPalette=90sAnime&avatarPalette=EarthBound');
  expect(writeOptions(v,'wall')).toBe('wallPalette=90sAnime');expect(writeOptions(v,'avatars')).toBe('avatarPalette=EarthBound');
  expect(v.chatPalette).toBe('EarthBound');expect(v.eventPalette).toBe('CatppuccinLatte-Green');
  expect(writeOptions(v,'chat')).toContain('chatPalette=EarthBound');expect(writeOptions(v,'chat')).not.toContain('eventPalette');
  expect(readOptions('?eventPalette=bad','events').eventPalette).toBe('theme');
 });
 it('inherits without persisting a concrete palette, and resolves only the exported view',()=>{
  const v=readOptions('?eventPalette=EarthBound&avatarPalette=original');
  expect(v.chatPalette).toBe('theme');
  expect(v.wallPalette).toBe('theme');
  expect(writeOptions(v,'chat')).toBe('');
  const resolved=resolveOverlayPalette(v,'chat','CatppuccinLatte-Green');
  expect(resolved.chatPalette).toBe('CatppuccinLatte-Green');
  expect(resolved.wallPalette).toBe('theme');
  expect(resolved.eventPalette).toBe('EarthBound');
  expect(v.chatPalette).toBe('theme');
  expect(writeOptions(resolved,'chat')).toBe('chatPalette=CatppuccinLatte-Green');
  expect(resolveOverlayPalette(v,'events','90sAnime').eventPalette).toBe('EarthBound');
  expect(resolveOverlayPalette(v,'avatars','90sAnime').avatarPalette).toBe('original');
  expect(writeOptions(resolveOverlayPalette(DEFAULT_OPTIONS,'wall','bad'),'wall')).toBe('wallPalette=original');
 });
 it('migrates automatically stored legacy defaults once, preserving named overrides and new explicit Original',()=>{
  const legacy={chat:{chatPalette:'original'},wall:{wallPalette:'EarthBound'}};
  expect(restoreSeparateSettings(null,legacy,'').chat.chatPalette).toBe('theme');
  expect(restoreSeparateSettings(null,legacy,'').wall.wallPalette).toBe('EarthBound');
  expect(restoreSeparateSettings(null,{...legacy,paletteInheritance:1},'').chat.chatPalette).toBe('original');
  expect(restoreSeparateSettings(null,legacy,'?chatPalette=original').chat.chatPalette).toBe('original');
 });
});
