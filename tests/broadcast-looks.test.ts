import {expect,it} from 'vitest';
import {BUILTIN_LOOK_KITS,applyLookKit,captureLookKit,restoreLookKits} from '../src/look-kits';
import {DEFAULT_OPTIONS,normalizeOptions,readOptions,writeOptions} from '../src/options';
const initial={chat:normalizeOptions({chatIgnoredUsers:'alice',chatCueGroup:8}),wall:normalizeOptions({wallMax:99}),avatars:normalizeOptions({}),events:normalizeOptions({eventVolume:35,eventOverrides:''})};
it('ships five coordinated visual families as actual look kits',()=>{
 for(const [name,frame] of [['Memory Card','psone'],['Pixel Quest','pixel'],['Classic Desktop','desktop'],['Glass Horizon','aero'],['Neon Interface','hud']]){
  const kit=BUILTIN_LOOK_KITS.find(k=>k.name===name)!;
  expect(kit).toBeTruthy();
  const next=applyLookKit(initial,kit);
  expect(next.chat.chatFrame).toBe(frame);expect(next.events.eventFrame).toBe(frame);
  expect(next.chat.chatIgnoredUsers).toBe('alice');expect(next.events.eventVolume).toBe(35);expect(next.wall.wallMax).toBe(99);
  expect(readOptions('?'+writeOptions(next.chat,'chat'),'chat').chatFrame).toBe(frame);
  expect(readOptions('?'+writeOptions(next.events,'events'),'events').eventFrame).toBe(frame);
 }
});
it('applies individual layers without changing other layer identities',()=>{
 const kit=BUILTIN_LOOK_KITS.find(k=>k.name==='Memory Card')!;
 const next=applyLookKit(initial,kit,['chat']);
 expect(next.chat.chatFrame).toBe('psone');expect(next.wall).toBe(initial.wall);expect(next.events).toBe(initial.events);expect(next.avatars).toBe(initial.avatars);
});
it('migrates old saved kits without rejecting them and normalizes unknown frames',()=>{
 const kit=captureLookKit('Old',initial,'original');
 delete kit.look.chat.chatFrame;delete kit.look.events.eventFrame;
 const restored=restoreLookKits([kit]);expect(restored).toHaveLength(1);
 expect(restored[0]!.look.chat.chatFrame).toBe('original');
 expect(DEFAULT_OPTIONS.eventFrame).toBe('original');
 expect(normalizeOptions({chatFrame:'https://untrusted.invalid/css'}).chatFrame).toBe('original');
});
