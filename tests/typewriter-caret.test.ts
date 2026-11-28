import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createChatFeed } from '../src/views';

const css = readFileSync('src/chat-motion.css', 'utf8');
const packet=(id:string,text:string)=>({
  id,timestamp:1,user:{name:id,badges:[]},
  parts:[{type:'text' as const,text}],
});

afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});

describe('typewriter caret and non-interrupting incoming messages',()=>{
  it.each([false,true])('continues the previous row as new chat reflows (smooth movement %s)',smoothReflow=>{
    vi.useFakeTimers();
    const root=document.createElement('div');
    const feed=createChatFeed(root,{
      letterEnter:'typewriter',letterEnterMs:480,enter:'none',exit:'none',
      smoothReflow,ttlMs:60000,
    });
    const original='The first message keeps typing and does not jump to the last letter when someone replies.';
    feed.receive(packet('first',original));
    const first=root.querySelector<HTMLElement>('[data-message-id="first"]')!;
    const letterCount=first.querySelectorAll('.overlay-letter').length;
    const caret=first.querySelector<HTMLElement>('.overlay-typewriter-caret')!;
    expect(caret).not.toBeNull();
    expect(caret.getAttribute('aria-hidden')).toBe('true');
    expect(first.querySelector('.overlay-message-content')?.textContent).toBe(original);
    expect(first.querySelectorAll('.overlay-typewriter-caret')).toHaveLength(1);
    const initial=Number(caret.previousElementSibling?.getAttribute('style')?.match(/--letter-index:\s*(\d+)/)?.[1]||0);
    vi.advanceTimersByTime(160);
    const before=Number((caret.previousElementSibling as HTMLElement)?.style.getPropertyValue('--letter-index'));
    expect(before).toBeGreaterThan(initial);
    feed.receive(packet('second','New message arrives and starts typing too.'));
    expect(root.querySelector('[data-message-id="first"]')).toBe(first);
    expect(first.dataset.typewriterComplete).toBeUndefined();
    expect(first.querySelectorAll('.overlay-letter')).toHaveLength(letterCount);
    expect(first.querySelector('.overlay-message-content')?.textContent).toBe(original);
    const second=root.querySelector<HTMLElement>('[data-message-id="second"]')!;
    expect(second.querySelectorAll('.overlay-typewriter-caret')).toHaveLength(1);
    expect(first.querySelectorAll('.overlay-typewriter-caret')).toHaveLength(1);
    vi.advanceTimersByTime(240);
    const after=Number((caret.previousElementSibling as HTMLElement)?.style.getPropertyValue('--letter-index'));
    expect(after).toBeGreaterThan(before);
    expect(css).not.toContain('animation: chat-letter-in-typewriter');
    expect(css).toContain('progressive DOM reveal');
    expect(css).not.toContain('data-typewriter-complete');
    feed.dispose();
    expect(root.childElementCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cursor stops once all graphemes are revealed, with no text, emote or timers leaked',()=>{
    vi.useFakeTimers();
    const root=document.createElement('div');
    const feed=createChatFeed(root,{letterEnter:'typewriter',letterEnterMs:320,ttlMs:60000,exit:'none'});
    feed.receive(packet('one','Hello 👩🏽‍💻 café'));
    const row=root.querySelector<HTMLElement>('[data-message-id="one"]')!;
    const text=row.querySelector('.overlay-message-content')?.textContent;
    const caret=row.querySelector('.overlay-typewriter-caret');
    expect(caret).not.toBeNull();
    vi.advanceTimersByTime(5000);
    expect(row.querySelector('.overlay-typewriter-caret')).toBeNull();
    expect(row.querySelector('.overlay-message-content')?.textContent).toBe(text);
    feed.removeMessage('one');
    expect(vi.getTimerCount()).toBe(0);
    feed.dispose();
  });

  it('tears down cursor immediately on moderation, refresh, clear and reduced-motion',()=>{
    vi.useFakeTimers();
    const root=document.createElement('div');
    const feed=createChatFeed(root,{letterEnter:'typewriter',ttlMs:60000});
    feed.receive(packet('first','First message with a moving cursor'));
    expect(root.querySelector('.overlay-typewriter-caret')).not.toBeNull();
    feed.removeMessage('first');
    expect(root.querySelector('.overlay-typewriter-caret')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    feed.receive(packet('second','Second message with a moving cursor'));
    feed.configure({showNames:false});
    feed.refreshAppearance();
    expect(root.querySelector('.overlay-typewriter-caret')).toBeNull();
    feed.receive(packet('third','Third message with a moving cursor'));
    expect(root.querySelector('.overlay-typewriter-caret')).not.toBeNull();
    feed.clear();
    expect(root.querySelector('.overlay-typewriter-caret')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    feed.dispose();

    vi.stubGlobal('matchMedia',()=>({matches:true}));
    const reducedRoot=document.createElement('div');
    const reduced=createChatFeed(reducedRoot,{letterEnter:'typewriter'});
    reduced.receive(packet('reduced','Text should remain accessible'));
    expect(reducedRoot.querySelector('.overlay-typewriter-caret')).toBeNull();
    reduced.dispose();
  });

  it('defines a visual-only blinking caret that respects reduced motion',()=>{
    expect(css).toContain('.overlay-typewriter-caret');
    expect(css).toContain('@keyframes chat-typewriter-caret-blink');
    expect(css).toMatch(/\.overlay-typewriter-caret\s*\{[^}]*animation:\s*chat-typewriter-caret-blink/);
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.overlay-typewriter-caret\s*\{[^}]*animation:\s*none\s*!important/);
  });
});

it('keeps the existing caret, content and progress through visual edits and no-op refreshes',()=>{
  vi.useFakeTimers();
  const root=document.createElement('div');
  const feed=createChatFeed(root,{letterEnter:'typewriter',letterEnterMs:480,ttlMs:60000});
  try{
    feed.receive(packet('visual','A long message which must keep typing as the inspector sliders change.'));
    const row=root.querySelector<HTMLElement>('[data-message-id=visual]')!;
    const content=row.querySelector('.overlay-message-content');
    const caret=row.querySelector('.overlay-typewriter-caret')!;
    vi.advanceTimersByTime(160);
    const position=caret.previousElementSibling;
    feed.configure({fontSize:34,usernameSize:18,radius:22,backgroundAlpha:0,lineHeight:1.7,stroke:2,shadow:'none',textAlign:'right'});
    feed.refreshAppearance();
    expect(row.querySelector('.overlay-message-content')).toBe(content);
    expect(row.querySelector('.overlay-typewriter-caret')).toBe(caret);
    expect(caret.previousElementSibling).toBe(position);
    expect(row.style.fontSize).toBe('34px');
    expect(row.style.borderRadius).toBe('22px');
    expect(row.style.boxShadow).toBe('none');
    expect(row.style.lineHeight).toBe('1.7');
    expect(row.style.textAlign).toBe('right');
    feed.refreshAppearance();
    expect(row.querySelector('.overlay-typewriter-caret')).toBe(caret);
    vi.advanceTimersByTime(240);
    expect(caret.previousElementSibling).not.toBe(position);
  }finally{feed.dispose();}
});

it('does not rebuild a new row already rendered with pending structural settings',()=>{
  vi.useFakeTimers();
  const root=document.createElement('div');
  const feed=createChatFeed(root,{letterEnter:'typewriter',letterEnterMs:480,ttlMs:60000});
  try{
    feed.receive(packet('old','This old row needs a structural refresh.'));
    feed.configure({showNames:false});
    feed.receive(packet('new','This new row already has the new settings.'));
    const row=root.querySelector('[data-message-id=new]')!;
    const caret=row.querySelector('.overlay-typewriter-caret');
    feed.refreshAppearance();
    expect(root.querySelector('[data-message-id=old] .overlay-typewriter-caret')).toBeNull();
    expect(row.querySelector('.overlay-typewriter-caret')).toBe(caret);
    expect(caret).not.toBeNull();
  }finally{feed.dispose();}
});

it.each(['scramble','split-flap'] as const)('preserves running %s glyphs across appearance-only refresh',letterEnter=>{
  vi.useFakeTimers();
  const root=document.createElement('div');
  const feed=createChatFeed(root,{letterEnter,letterEnterMs:1000,ttlMs:60000});
  try{
    feed.receive(packet('visual','Signal acquisition remains active.'));
    const glyph=root.querySelector<HTMLElement>('[data-scrambling]')!;
    expect(glyph).not.toBeNull();
    feed.configure({fontSize:31,backgroundAlpha:40});
    feed.refreshAppearance();
    expect(root.querySelector('[data-scrambling]')).toBe(glyph);
    vi.advanceTimersByTime(5000);
    expect(root.querySelector('[data-scrambling]')).toBeNull();
  }finally{feed.dispose();}
});
