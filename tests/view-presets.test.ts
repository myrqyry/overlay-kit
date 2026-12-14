import {expect,it} from 'vitest';
import {ALL_VIEW_PRESETS,createStudioShowcaseBackup,listViewPresets,getViewPreset} from '../src/view-presets';
import {parseEditorBackup} from '../src/editor-backup';
import {DEFAULT_OPTIONS,normalizeOptions,readOptions,writeOptions,type OverlayEditorView} from '../src/options';
import {parseTriggerRules,TRIGGER_RULE_PRESETS} from '../src/overlay-triggers';
import {parseEventOverrides,serializeEventOverrides,EVENT_OVERRIDE_PRESETS} from '../src/event-overrides';
import {parseEventTemplates,EVENT_TEMPLATE_PRESETS} from '../src/event-templates';
it('provides stable unique view presets with canonical option values and URL round trips',()=>{
 expect(ALL_VIEW_PRESETS).toHaveLength(23);
 expect(new Set(ALL_VIEW_PRESETS.map(p=>p.id)).size).toBe(23);
 for(const preset of ALL_VIEW_PRESETS){
  expect(getViewPreset(preset.view,preset.id)).toBe(preset);
  expect(listViewPresets(preset.view)).toContain(preset);
  const normalized=normalizeOptions({...DEFAULT_OPTIONS,...preset.overrides});
  for(const [key,value] of Object.entries(preset.overrides))expect(normalized[key as keyof typeof normalized],preset.id+' '+key).toEqual(value);
  expect(readOptions(writeOptions(preset.settings,preset.view),preset.view)).toEqual(preset.settings);
 }
});
it('parses every built-in recipe without dropping rules',()=>{
 expect(TRIGGER_RULE_PRESETS).toHaveLength(5);
 for(const recipe of TRIGGER_RULE_PRESETS){const parsed=parseTriggerRules(recipe.rules,recipe.view);expect(parsed.errors,recipe.id).toEqual([]);expect(parsed.rules.length).toBeGreaterThan(0);}
 expect(EVENT_OVERRIDE_PRESETS).toHaveLength(3);
 for(const recipe of EVENT_OVERRIDE_PRESETS)expect(parseEventOverrides(serializeEventOverrides(recipe.overrides))).toEqual(recipe.overrides);
 expect(EVENT_TEMPLATE_PRESETS).toHaveLength(3);
 for(const recipe of EVENT_TEMPLATE_PRESETS){const parsed=parseEventTemplates(recipe.templates);expect(parsed.errors,recipe.id).toEqual([]);expect(parsed.rules.length).toBeGreaterThan(0);}
});
it('produces a valid importable showcase using the real backup parser',()=>{
 const backup=createStudioShowcaseBackup();
 expect(parseEditorBackup(JSON.parse(JSON.stringify(backup)))).toEqual(backup);
 for(const view of ['chat','wall','avatars','events'] as OverlayEditorView[])expect(Object.keys(backup.presets[view])).toHaveLength(listViewPresets(view).length);
 expect(backup.stage?.compositions).toHaveLength(5);
 expect(backup.lookKits).toHaveLength(16);
});
