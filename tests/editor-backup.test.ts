import {describe,expect,it} from 'vitest';
import {DEFAULT_OPTIONS,normalizeOptions} from '../src/options';
import {createEditorBackup,parseEditorBackup} from '../src/editor-backup';

describe('whole-editor user settings backup',()=>{
  it('round-trips all four overlay settings, active overlay and per-overlay user presets',()=>{
    const settings={
      wall:normalizeOptions({...DEFAULT_OPTIONS,wallSize:72}),
      chat:normalizeOptions({...DEFAULT_OPTIONS,font:34}),
      avatars:normalizeOptions({...DEFAULT_OPTIONS,avatarsMax:31}),
      events:normalizeOptions({...DEFAULT_OPTIONS,eventDuration:11}),
    };
    const presets={
      wall:{Soft:normalizeOptions({...DEFAULT_OPTIONS,motion:'float'})},
      chat:{Compact:normalizeOptions({...DEFAULT_OPTIONS,max:12})},
      avatars:{Crowd:normalizeOptions({...DEFAULT_OPTIONS,avatarsMax:40})},
      events:{Top:normalizeOptions({...DEFAULT_OPTIONS,eventPosition:'top'})},
    };
    const backup=createEditorBackup(settings,presets,'chat');
    expect(backup).toMatchObject({
      version:1,
      kind:'overlay-kit-user-settings',
      activeView:'chat',
      settings:{wall:{wallSize:72},chat:{font:34},avatars:{avatarsMax:31},events:{eventDuration:11}},
    });
    const restored=parseEditorBackup(JSON.parse(JSON.stringify(backup)));
    expect(restored).toEqual(backup);
  });

  it('rejects partial or wrong-kind files instead of silently treating them as a single-overlay preset',()=>{
    expect(()=>parseEditorBackup({version:1,settings:{font:30}})).toThrow(/all user settings/i);
    expect(()=>parseEditorBackup({
      version:1,kind:'overlay-kit-user-settings',activeView:'wall',
      settings:{wall:{},chat:{},avatars:{}},presets:{wall:{},chat:{},avatars:{},events:{}},
    })).toThrow(/overlay settings/i);
  });
});

import {readFileSync} from 'node:fs';
import {restoreStageLayout,switchStageFormat,updateStageRegion} from '../src/stage-layout';
import {saveStageComposition} from '../src/stage-compositions';
import {BACKUP_SCHEMA_VERSION,createSparseEditorBackup,migrateBackup,VIEW_KEYS} from '../src/editor-backup';
it('round-trips stage layouts and named compositions and leaves legacy backups optional',()=>{
 const settings={wall:DEFAULT_OPTIONS,chat:DEFAULT_OPTIONS,avatars:DEFAULT_OPTIONS,events:DEFAULT_OPTIONS};
 const presets={wall:{},chat:{},avatars:{},events:{}};
 const layout=updateStageRegion(switchStageFormat(restoreStageLayout(null),'portrait'),'chat',{x:0,y:50,width:100,height:50});
 const stage={layout,compositions:saveStageComposition([],'Vertical',layout)};
 const backup=createEditorBackup(settings,presets,'chat',stage);
 expect(parseEditorBackup(JSON.parse(JSON.stringify(backup))).stage).toEqual(stage);
 expect(parseEditorBackup(createEditorBackup(settings,presets,'chat')).stage).toBeUndefined();
 expect(()=>parseEditorBackup({...backup,stage:{layout:{version:99},compositions:[]}})).toThrow(/stage/i);
});

describe('schema v2 migration, native eventOverrides and sparse view-scoped backups (E-34/E-51/E-21)',()=>{
 it('partitions active option keys cleanly across the four views',()=>{
  const all=[...VIEW_KEYS.wall,...VIEW_KEYS.chat,...VIEW_KEYS.avatars,...VIEW_KEYS.events];
  expect(new Set(all).size).toBe(all.length);
  const unowned=Object.keys(DEFAULT_OPTIONS).filter(k=>!all.includes(k as keyof typeof DEFAULT_OPTIONS)).sort();
  expect(unowned).toEqual(['chatStyle','stripRows']);
  expect(VIEW_KEYS.events).toContain('eventOverrides');
  expect(VIEW_KEYS.wall).not.toContain('eventOverrides');
 });

 it('migrates v1 backups to sparse v2 with native eventOverrides arrays while preserving unknown top-level fields',()=>{
  const rawV1={
   ...createEditorBackup(
    {
     wall:normalizeOptions({...DEFAULT_OPTIONS,wallSize:64}),
     chat:normalizeOptions({...DEFAULT_OPTIONS,font:28}),
     avatars:normalizeOptions({...DEFAULT_OPTIONS,avatarsMax:18}),
     events:normalizeOptions({...DEFAULT_OPTIONS,eventOverrides:JSON.stringify([{kind:'raid',settings:{accent:'amber'}}])}),
    },
    {wall:{},chat:{},avatars:{},events:{}},
    'wall',
   ),
   activeView:'pusher',
   customMeta:'keep-me',
  };
  const v2=migrateBackup(rawV1,BACKUP_SCHEMA_VERSION);
  expect(v2.version).toBe(2);
  expect(v2.activeView).toBe('wall');
  expect(v2.customMeta).toBe('keep-me');
  const settings=v2.settings as Record<string,Record<string,unknown>>;
  expect(Array.isArray(settings.events.eventOverrides)).toBe(true);
  expect(settings.events.eventOverrides).toEqual([{kind:'raid',settings:{accent:'amber'}}]);
  expect('font' in settings.wall).toBe(false);
  expect('wallSize' in settings.chat).toBe(false);
  expect('eventOverrides' in settings.wall).toBe(false);
  expect(()=>migrateBackup({...rawV1,version:99})).toThrow(/unsupported/i);
 });

 it('round-trips sparse v2 backups through parseEditorBackup without losing view-owned settings',()=>{
  const v2=createSparseEditorBackup(
   {
    wall:normalizeOptions({...DEFAULT_OPTIONS,wallSize:77}),
    chat:normalizeOptions({...DEFAULT_OPTIONS,font:31}),
    avatars:normalizeOptions({...DEFAULT_OPTIONS,avatarsMax:24}),
    events:normalizeOptions({...DEFAULT_OPTIONS,eventOverrides:[{kind:'cheer',minCount:100,settings:{accent:'mint'}}]}),
   },
   {wall:{Big:{...DEFAULT_OPTIONS,wallSize:90}},chat:{},avatars:{},events:{}},
   'events',
  );
  const restored=parseEditorBackup(JSON.parse(JSON.stringify(v2)));
  expect(restored.settings.wall.wallSize).toBe(77);
  expect(restored.settings.chat.font).toBe(31);
  expect(restored.settings.avatars.avatarsMax).toBe(24);
  expect(restored.presets.wall.Big.wallSize).toBe(90);
  expect(JSON.parse(restored.settings.events.eventOverrides)).toEqual([{kind:'cheer',minCount:100,settings:{accent:'mint'}}]);
 });

 it('migrates studio-showcase-backup.json read-only with substantial byte reduction and view fidelity',()=>{
  const raw=readFileSync('public/presets/studio-showcase-backup.json','utf8');
  const v1=JSON.parse(raw);
  const v2=migrateBackup(v1,BACKUP_SCHEMA_VERSION);
  const v2Json=JSON.stringify(v2,null,2);
  expect(v2Json.length).toBeLessThan(raw.length*0.5);
  const restoredV1=parseEditorBackup(v1);
  const restoredV2=parseEditorBackup(v2);
  for(const view of ['wall','chat','avatars','events'] as const){
   for(const key of VIEW_KEYS[view]){
    expect(restoredV2.settings[view][key]).toEqual(restoredV1.settings[view][key]);
   }
  }
 });
});
