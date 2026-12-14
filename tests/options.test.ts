import { describe, expect, it } from 'vitest';
import {isLiveRangePreview} from '../src/preview-settings';
import { OPTION_DEFINITIONS, DEFAULT_OPTIONS, normalizeOptions, readOptions, writeOptions, PRESETS, isOptionApplicable, diffFromDefaults } from '../src/options';

describe('Overlay Kit option definitions and versioned preset contract', () => {
  it('has a unique declarative control for every option and safe defaults', () => {
    expect(new Set(OPTION_DEFINITIONS.map(item => item.key)).size).toBe(OPTION_DEFINITIONS.length);
    expect(OPTION_DEFINITIONS.length).toBeGreaterThanOrEqual(16);
    for (const item of OPTION_DEFINITIONS) {
      expect(item.label.length).toBeGreaterThan(2);
      expect(item.section).toMatch(/^(Shared|Chat|Wall|Avatars|Events) /);
      expect(Object.hasOwn(DEFAULT_OPTIONS, item.key)).toBe(true);
      expect(normalizeOptions({ [item.key]: DEFAULT_OPTIONS[item.key] })[item.key])
        .toBe(DEFAULT_OPTIONS[item.key]);
    }
  });

  it('sanitizes range boundaries, enum inputs and invalid values without accepting unknown options', () => {
    const result = normalizeOptions({
      font: 900, ttl: -5, size: Number.NaN, motion: 'javascript:evil',
      showBadges: 'false', align: 'right', fontFamily: 'mono', unknown: '<img onerror=alert(1)>',
    });
    expect(result.font).toBe(64);
    expect(result.ttl).toBe(1);
    expect(result.size).toBe(DEFAULT_OPTIONS.size);
    expect(result.motion).toBe(DEFAULT_OPTIONS.motion);
    expect(result.showBadges).toBe(false);
    expect(result.align).toBe('right');
    expect(result.fontFamily).toBe('mono');
    expect(Object.hasOwn(result, 'unknown')).toBe(false);
  });

  it('roundtrips URL values and honors explicit true and false with minimal query size', () => {
    const custom = normalizeOptions({
      ...DEFAULT_OPTIONS, font: 30, align: 'center', motion: 'bounce',
      showBadges: false, showNames: true, showTimestamp: true, stroke: 2,
      shadow: 'strong', wallSpeed: 1.7,
    });
    const query = writeOptions(custom);
    expect(query).toContain('font=30');
    expect(query).toContain('badges=0');
    expect(query).not.toContain('names=1');
    expect(readOptions('?' + query)).toEqual(custom);
  });

  it('roundtrips bounded explicit ignored-user lists for chat, wall and avatars', () => {
    const custom = normalizeOptions({
      chatIgnoredUsers:' @NightBot, CloudCat, nightbot ',
      wallIgnoredUsers:'StreamElements',
      avatarIgnoredUsers:'Moobot',
    });
    expect(custom.chatIgnoredUsers).toBe('nightbot,cloudcat');
    expect(custom.wallIgnoredUsers).toBe('streamelements');
    expect(custom.avatarIgnoredUsers).toBe('moobot');
    expect(readOptions('?chatIgnore=NightBot%2CCloudCat','chat').chatIgnoredUsers)
      .toBe('nightbot,cloudcat');
    expect(writeOptions(custom,'chat')).toContain('chatIgnore=nightbot%2Ccloudcat');
    expect(writeOptions(custom,'wall')).toContain('wallIgnore=streamelements');
    expect(writeOptions(custom,'avatars')).toContain('avatarIgnore=moobot');
  });

  it('validates versioned imported presets and rejects future schema versions', () => {
    expect(normalizeOptions({ version: 1, settings: { font: 25, showNames: false } }).font).toBe(25);
    expect(() => normalizeOptions({ version: 2, settings: { font: 99 } })).toThrow(/version/);
    expect(Object.keys(PRESETS)).toContain('classic');
    for (const preset of Object.values(PRESETS)) {
      expect(normalizeOptions(preset)).toEqual(preset);
    }
  });
});

describe('display admission options',()=>{
  it('keeps existing default URLs and independently round-trips opt-in filters and bounded wall caps',()=>{
    const value=normalizeOptions({chatHideCommands:true,chatHideEmoteOnly:true,wallMaxPerMessage:999,wallMaxDuplicates:2});
    expect(value.wallMaxPerMessage).toBe(20);
    expect(readOptions('?'+writeOptions(value,'chat'),'chat')).toMatchObject({chatHideCommands:true,chatHideEmoteOnly:true,wallMaxPerMessage:0});
    expect(readOptions('?'+writeOptions(value,'wall'),'wall')).toMatchObject({chatHideCommands:false,wallMaxPerMessage:20,wallMaxDuplicates:2});
  });
});

describe('manifest metadata',()=>{
  it('owns every editable default and accounts for only the two retired settings',()=>{
    expect(OPTION_DEFINITIONS.length).toBe(new Set(OPTION_DEFINITIONS.map(d=>d.query)).size);
    expect(Object.keys(DEFAULT_OPTIONS).filter(k=>!OPTION_DEFINITIONS.some(d=>d.key===k)).sort()).toEqual(['chatStyle','stripRows']);
    for(const def of OPTION_DEFINITIONS){
      expect(def.defaultValue).toBe(DEFAULT_OPTIONS[def.key]);
      expect(isLiveRangePreview(def.key)).toBe(def.previewMode==='live-range');
      if(def.previewMode==='live-range')expect(def.kind).toBe('range');
      expect(isOptionApplicable(def.key,DEFAULT_OPTIONS)).toBe(def.when?.(DEFAULT_OPTIONS)??true);
    }
  });
  it('declares applicability for the entire dependent control families',()=>{
    const off=normalizeOptions({chatLayout:'spotlight'});
    const on=normalizeOptions({wallSafeZone:true,wallField:'recursion',edgeFadeUnit:'pixels',edgeFadeStyle:'steps',edgeFadePattern:'dots',nameplateStyle:'inline',messageBackground:'name-paint',letterEnter:'rise',smoothReflow:true});
    for(const def of OPTION_DEFINITIONS){
      if(def.key.startsWith('wallSafe')&&def.key!=='wallSafeZone'||def.key.startsWith('wallTrail')){
        expect(def.when).toBeTypeOf('function');
        expect(def.when!(off)).toBe(false);expect(def.when!(on)).toBe(true);
      }
      if(def.key.startsWith('edgeFade')){expect(def.when).toBeTypeOf('function');expect(def.when!(off)).toBe(false);}
    }
    expect(isOptionApplicable('edgeFadePixels',on)).toBe(true);
    expect(isOptionApplicable('edgeFade',on)).toBe(false);
    expect(isOptionApplicable('messagePaintBlur',on)).toBe(true);
    expect(isOptionApplicable('letterEnterMs',on)).toBe(true);
  });
  it('reports normalized modified settings by view without discarding hidden values',()=>{
    const custom=normalizeOptions({...DEFAULT_OPTIONS,font:30,wallSafeZone:false,wallSafeX:40,wallSpeed:1.5,enterMs:500});
    expect(diffFromDefaults('chat',custom)).toEqual({font:30,enterMs:500});
    expect(diffFromDefaults('wall',custom)).toEqual({wallSafeX:40,wallSpeed:1.5});
    expect(diffFromDefaults('events',custom)).toEqual({});
  });
});

it('round-trips only built-in mascot selections and rejects arbitrary adapter IDs',()=>{
 const settings=normalizeOptions({avatarMascot:'sprout'});
 expect(readOptions(writeOptions(settings,'avatars'),'avatars').avatarMascot).toBe('sprout');
 expect(normalizeOptions({avatarMascot:'https://example.org/untrusted.js'}).avatarMascot).toBe('builtin');
});
