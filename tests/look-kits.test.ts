import {expect,it} from 'vitest';
import {DEFAULT_OPTIONS,normalizeOptions} from '../src/options';
import {captureLookKit,applyLookKit,restoreLookKits,saveLookKit,BUILTIN_LOOK_KITS} from '../src/look-kits';
import {createEditorBackup,parseEditorBackup} from '../src/editor-backup';
const initial={wall:normalizeOptions({...DEFAULT_OPTIONS,wallPalette:'theme',wallStyle:'cut-paper',wallTriggerRules:'raid -> pulse 6s',wallMax:99}),chat:normalizeOptions({...DEFAULT_OPTIONS,font:36,chatIgnoredUsers:'someone',chatCueGroup:8}),avatars:normalizeOptions({...DEFAULT_OPTIONS,avatarSpecies:'mixed'}),events:normalizeOptions({...DEFAULT_OPTIONS,eventStyle:'chat-paper',eventVolume:70,eventOverrides:'',eventSpeechEnabled:true})};
it('captures only appearance and resolves inherited colors without changing studio chrome',()=>{
 const kit=captureLookKit('Paper',initial,'CatppuccinLatte-Peach');
 expect(kit.look.wall).toMatchObject({wallPalette:'CatppuccinLatte-Peach',wallStyle:'cut-paper'});
 expect(kit.look.chat.font).toBe(36);
 expect(kit.look.chat).not.toHaveProperty('chatStyle');
 expect(kit.look.chat).not.toHaveProperty('chatCueGroup');
 expect(kit.look.wall).not.toHaveProperty('wallTriggerRules');
 expect(kit.look.events).not.toHaveProperty('eventVolume');
 const result=applyLookKit(initial,kit);
 expect(result.wall.wallMax).toBe(99);
 expect(result.chat.chatCueGroup).toBe(8);
 expect(result.chat.chatIgnoredUsers).toBe(initial.chat.chatIgnoredUsers);
 expect(result.events.eventSpeechEnabled).toBe(true);
 expect(result.events.eventVolume).toBe(70);
});
it('normalizes imported allowlisted values and rejects duplicate names and malformed records',()=>{
 const kit=captureLookKit('Paper',initial,'original');
 const imported=restoreLookKits([{...kit,look:{...kit.look,chat:{...kit.look.chat,font:9999,chatCueGroup:99}}},kit,{name:'bad',look:{}}]);
 expect(imported).toHaveLength(1);
 expect(imported[0]!.look.chat).not.toHaveProperty('chatCueGroup');
 expect(applyLookKit(initial,imported[0]!).chat.font).toBe(normalizeOptions({font:9999}).font);
 expect(()=>saveLookKit([kit],'Paper',initial,'original')).toThrow(/already/);
 expect(()=>captureLookKit(' ',initial,'original')).toThrow();
});
it('built-in kits leave nonappearance fields unchanged and round-trip backups',()=>{
 for(const kit of BUILTIN_LOOK_KITS){
  const next=applyLookKit(initial,kit);
  expect(next.wall.wallTriggerRules).toBe(initial.wall.wallTriggerRules);
  expect(next.events.eventVolume).toBe(70);
  expect(next.chat.chatCueGroup).toBe(8);
  expect(next.chat.chatStyle).toBe('plain');
 }
 const saved=saveLookKit([],'Custom',initial,'original');
 const backup=createEditorBackup(initial,{wall:{},chat:{},avatars:{},events:{}},'wall',undefined,saved);
 expect(parseEditorBackup(JSON.parse(JSON.stringify(backup))).lookKits).toEqual(saved);
 expect(parseEditorBackup(createEditorBackup(initial,{wall:{},chat:{},avatars:{},events:{}},'wall')).lookKits).toBeUndefined();
});

it('includes the expanded catalog without changing existing kit identities',()=>{
 expect(BUILTIN_LOOK_KITS).toHaveLength(16);
 expect(new Set(BUILTIN_LOOK_KITS.map(kit=>kit.name)).size).toBe(16);
 expect(BUILTIN_LOOK_KITS[0].name).toBe('Paper Garden');
 expect(restoreLookKits(BUILTIN_LOOK_KITS)).toEqual(BUILTIN_LOOK_KITS);
});
