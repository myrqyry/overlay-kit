import {afterEach,expect,it,vi} from 'vitest';
import {createEmojiNode,createEmojiFailureCache,emojiImageUrl} from '../src/emoji-service';
import {createChatMessageElement,createEmoteArtwork} from '../src/renderers';
afterEach(()=>{vi.restoreAllMocks();});
it('bounds failure entries and permits retry after a fixed timeout without extending it on hits',()=>{
 let now=0;
 const cache=createEmojiFailureCache(2,100,()=>now);
 cache.fail('a');now=10;cache.fail('b');
 expect(cache.has('a')).toBe(true);
 cache.fail('c');expect(cache.has('a')).toBe(false);
 now=99;expect(cache.has('b')).toBe(true);
 now=110;expect(cache.has('b')).toBe(false);expect(cache.has('c')).toBe(false);
 cache.fail('a');cache.success('a');expect(cache.has('a')).toBe(false);
});
it('shares failed URL knowledge between chat and wall while keeping providers distinct',()=>{
 const emoji='🫠',root=document.createElement('div');
 const first=createEmojiNode(emoji,'twemoji') as HTMLImageElement;
 root.append(first);first.dispatchEvent(new Event('error'));
 expect(root.textContent).toBe(emoji);
 const chat=createChatMessageElement({id:'x',timestamp:1,user:{name:'x',badges:[]},parts:[{type:'text',text:emoji}]},{emojiService:'twemoji'});
 expect(chat.querySelector('img[data-unicode-emoji]')).toBeNull();
 expect(chat.querySelector('.overlay-message-content')?.textContent).toBe(emoji);
 const wall=createEmoteArtwork({id:'unicode:x',code:emoji,provider:'unicode-emoji',emojiService:'twemoji',url:emojiImageUrl(emoji,'twemoji')!,overlays:[],modifiers:[]});
 expect(wall.querySelector('img')).toBeNull();expect(wall.textContent).toBe(emoji);
 expect(createEmojiNode(emoji,'openmoji')).toBeInstanceOf(HTMLImageElement);
 expect(createEmojiNode(emoji,'system').textContent).toBe(emoji);
});
it('retries after expiry and clears a failure when an already in-flight image succeeds',()=>{
 let now=1000;vi.spyOn(performance,'now').mockImplementation(()=>now);
 const emoji='🦥',a=createEmojiNode(emoji,'noto') as HTMLImageElement,b=createEmojiNode(emoji,'noto') as HTMLImageElement;
 a.dispatchEvent(new Event('error'));expect(createEmojiNode(emoji,'noto').nodeType).toBe(Node.TEXT_NODE);
 b.dispatchEvent(new Event('load'));expect(createEmojiNode(emoji,'noto')).toBeInstanceOf(HTMLImageElement);
 const c=createEmojiNode(emoji,'noto') as HTMLImageElement;c.dispatchEvent(new Event('error'));
 now+=299999;expect(createEmojiNode(emoji,'noto').nodeType).toBe(Node.TEXT_NODE);
 now++;expect(createEmojiNode(emoji,'noto')).toBeInstanceOf(HTMLImageElement);
});
