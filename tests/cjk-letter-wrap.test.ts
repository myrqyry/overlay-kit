import {expect,it} from 'vitest';
import {decorateChatLetters,MAX_ANIMATED_LETTERS} from '../src/letter-motion';
const decorate=(text:string,typewriter=false)=>{
 const root=document.createElement('div');root.textContent=text;
 const count=decorateChatLetters(root,false,typewriter);
 const groups=Array.from(root.querySelectorAll('.overlay-letter-word'),e=>e.textContent);
 return {root,count,groups};
};
it('offers grapheme boundaries inside short Chinese, Japanese and Korean runs',()=>{
 for(const text of ['你好世界欢迎来到直播间','こんにちは世界へようこそ','안녕하세요반갑습니다']){
  const {root,count,groups}=decorate(text);
  expect(groups).toEqual(Array.from(text));expect(count).toBe(Array.from(text).length);
  expect(root.textContent).toBe(text);
 }
});
it('keeps common opening and closing punctuation and small kana with adjacent text',()=>{
 const {groups,root}=decorate('「日本語」、きゃっと。你好（世界）！');
 expect(groups).toEqual(['「日','本','語」、','きゃっ','と。','你','好','（世','界）！']);
 expect(root.textContent).toBe('「日本語」、きゃっと。你好（世界）！');
});
it('preserves Latin word groups, grapheme clusters and existing artwork',()=>{
 const root=document.createElement('div');
 const artwork=document.createElement('span');artwork.className='overlay-emote';
 const img=document.createElement('img');artwork.append(img);
 const text='hello日本語world か\u3099漢\u{E0100}👩🏽‍💻';
 root.append(text,artwork);
 const count=decorateChatLetters(root,true);
 expect(Array.from(root.querySelectorAll('.overlay-letter-word'),e=>e.textContent)).toEqual(['hello','日','本','語','world','か\u3099','漢\u{E0100}','👩🏽‍💻']);
 expect(root.textContent).toBe(text);expect(root.querySelector('.overlay-emote img')).toBe(img);
 expect(count).toBe(16);
 expect(root.querySelectorAll('[data-scramble-ready]')).toHaveLength(10);
});
it('preserves exact typewriter index sequence, whitespace and original text',()=>{
 const text='你好 A\n「世界」';
 const {root,count,groups}=decorate(text,true);
 expect(groups).toEqual(['你','好','A','「世','界」']);
 expect(root.textContent).toBe(text);
 expect(count).toBe(9);
 expect(Array.from(root.querySelectorAll<HTMLElement>('.overlay-typewriter-step'),e=>Number(e.style.getPropertyValue('--letter-index')))).toEqual(Array.from({length:count},(_,i)=>i));
 expect(root.querySelectorAll('.overlay-typewriter-space')).toHaveLength(2);
});
it('keeps Latin and other non-CJK word grouping and the animation budget',()=>{
 expect(decorate('hello there مرحبا').groups).toEqual(['hello','there','مرحبا']);
 const text='界'.repeat(MAX_ANIMATED_LETTERS+1);
 const result=decorate(text);
 expect(result.count).toBe(0);expect(result.root.textContent).toBe(text);expect(result.groups).toEqual([]);
});
