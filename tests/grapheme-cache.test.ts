import {expect,it} from 'vitest';
import {splitEmojiText} from '../src/emoji-service';
import {decorateChatLetters} from '../src/letter-motion';


it('reuses one grapheme segmenter across emoji and letter render paths',()=>{
  const Original=Intl.Segmenter;
  let created=0;
  const descriptor=Object.getOwnPropertyDescriptor(Intl,'Segmenter')!;
  Object.defineProperty(Intl,'Segmenter',{...descriptor,value:class extends Original{
    constructor(...args:ConstructorParameters<typeof Original>){super(...args);created++;}
  }});
  try{
    expect(splitEmojiText('A 👩🏽‍💻')).toEqual([{type:'text',text:'A '},{type:'emoji',text:'👩🏽‍💻'}]);
    expect(splitEmojiText('🇺🇸')).toEqual([{type:'emoji',text:'🇺🇸'}]);
    const root=document.createElement('div');
    root.append(document.createTextNode('e\u0301'),document.createTextNode('👩🏽‍💻'));
    expect(decorateChatLetters(root)).toBe(2);
    expect(root.textContent).toBe('e\u0301👩🏽‍💻');
    expect(created).toBe(1);
  }finally{Object.defineProperty(Intl,'Segmenter',descriptor);}
});

it('preserves the distinct legacy runtime fallbacks when Segmenter is absent',()=>{
  const descriptor=Object.getOwnPropertyDescriptor(Intl,'Segmenter')!;
  Object.defineProperty(Intl,'Segmenter',{...descriptor,value:undefined});
  try{
    expect(splitEmojiText('A😀')).toEqual([{type:'text',text:'A😀'}]);
    const root=document.createElement('div');
    root.textContent='AB';
    expect(decorateChatLetters(root)).toBe(2);
    expect(root.textContent).toBe('AB');
  }finally{Object.defineProperty(Intl,'Segmenter',descriptor);}
});
