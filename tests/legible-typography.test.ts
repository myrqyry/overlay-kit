import {expect,it,vi} from 'vitest';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import {createChatFeed} from '../src/views';
import {googleFontCssUrl,loadGoogleFont} from '../src/google-fonts';
import {createGoogleFontPicker} from '../demo/font-picker';
it('normalizes and round trips independent chat typography controls',()=>{
 const o=normalizeOptions({fontWeight:650,letterSpacing:1.25});
 expect(o).toMatchObject({fontWeight:700,letterSpacing:1.3});
 expect(readOptions(writeOptions(o,'chat'),'chat')).toMatchObject({fontWeight:700,letterSpacing:1.3});
 expect(readOptions(writeOptions(o,'wall'),'wall')).toMatchObject({fontWeight:400,letterSpacing:0});
 expect(normalizeOptions({fontWeight:9000,letterSpacing:-99})).toMatchObject({fontWeight:700,letterSpacing:0});
});
it('updates mounted typography in place without replacing content',()=>{
 const root=document.createElement('div'),feed=createChatFeed(root,{fontWeight:400,letterSpacing:0});
 try{
  feed.receive({id:'one',timestamp:Date.now(),user:{name:'Fox',badges:[]},parts:[{type:'text',text:'Il1 O0'}]});
  const row=root.querySelector<HTMLElement>('[data-message-id]')!,content=row.querySelector('.overlay-message-content');
  feed.configure({fontWeight:600,letterSpacing:1.2});feed.refreshAppearance();
  expect(row.style.fontWeight).toBe('600');expect(row.style.letterSpacing).toBe('1.2px');
  expect(row.querySelector('.overlay-message-content')).toBe(content);
  feed.configure({fontWeight:400,letterSpacing:0});feed.refreshAppearance();
  expect(row.style.fontWeight).toBe('');expect(row.style.letterSpacing).toBe('');
 }finally{feed.dispose();}
});
it('requests a real weight, reuses the same sheet and falls back without retry churn',()=>{
 expect(googleFontCssUrl('Lexend',600)).toContain('family=Lexend%3Awght%40600');
 expect(googleFontCssUrl('Lexend',400)).toBe(googleFontCssUrl('Lexend'));
 loadGoogleFont('Lexend',document,600);
 const link=document.querySelector<HTMLLinkElement>('link[data-google-font-sheet]')!;
 expect(link.href).toContain('weight=600');
 link.dispatchEvent(new Event('error'));
 expect(link.href).toContain('wght%40600');
 link.dispatchEvent(new Event('error'));
 expect(link.href).not.toContain('wght');
 loadGoogleFont('Lexend',document,600);
 expect(document.querySelector('link[data-google-font-sheet]')).toBe(link);
 loadGoogleFont('Lexend',document,700);
 expect(document.querySelector('link[data-google-font-sheet]')).not.toBe(link);
 loadGoogleFont('',document);
});
it('exposes curated quick-picks without loading the full catalog or unselected fonts',()=>{
 const pick=vi.fn(),picker=createGoogleFontPicker(pick);
 document.body.append(picker.element);
 try{
  const buttons=Array.from(picker.element.querySelectorAll<HTMLButtonElement>('[data-legible-font]'));
  expect(buttons.map(b=>b.textContent)).toEqual(['Atkinson Hyperlegible','Lexend','IBM Plex Sans']);
  buttons[1]!.click();expect(pick).toHaveBeenCalledWith('Lexend');
  picker.setValue('Lexend',600,1.2);
  const specimen=picker.element.querySelector<HTMLElement>('.font-specimen')!;
  expect(specimen.style.fontWeight).toBe('600');expect(specimen.style.letterSpacing).toBe('1.2px');
  expect(document.querySelectorAll('link[data-google-font-sheet]')).toHaveLength(1);
 }finally{picker.dispose();picker.element.remove();loadGoogleFont('',document);}
});
