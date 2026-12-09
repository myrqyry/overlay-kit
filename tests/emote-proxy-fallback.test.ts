// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://myrqyry.github.io/overlay-kit/"}
import {describe,expect,it} from 'vitest';
import {createEmoteArtwork} from '../src/renderers';

describe('Pages emote image fallback',()=>{
  const source='https://cdn.betterttv.net/emote/573d38b50ffbf6cc5cc38dc9/2x';
  const render=(url=source)=>createEmoteArtwork({id:'test',code:'Test',url,overlays:[],modifiers:[]}).querySelector('img')!;
  it('uses the direct provider image first, then retries an approved source only once',()=>{
    expect(document.location.origin).toBe('https://myrqyry.github.io');
    const img=render();
    expect(img.src).toBe(source);
    img.dispatchEvent(new Event('error'));
    expect(img.src).toBe('https://sketchy-chat.vercel.app/api/emote?url='+encodeURIComponent(source));
    expect(img.crossOrigin).toBe('anonymous');
    img.dispatchEvent(new Event('error'));
    expect(img.src).toBe('https://sketchy-chat.vercel.app/api/emote?url='+encodeURIComponent(source));
  });
  it('never proxies an unrelated host or bundled asset',()=>{
    const other=render('https://example.org/emote/id/2x');
    other.dispatchEvent(new Event('error'));
    expect(other.src).toBe('https://example.org/emote/id/2x');
    const local=render('/overlay-kit/example.svg');
    local.dispatchEvent(new Event('error'));
    expect(local.src).toBe('https://myrqyry.github.io/overlay-kit/example.svg');
  });
});
