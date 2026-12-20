import {SHARED_VISUAL_ENTRANCES,SHARED_VISUAL_EXITS,type SharedVisualEntrance,type SharedVisualExit} from './shared-visual-motion';
import {EVENT_SOUNDS,type EventSound} from './event-chimes';
export type AlertKind = 'subscription'|'gift-subscription'|'raid'|'follow'|'cheer'|'donation'|'reward-redemption'|'shoutout'|'ad-break';
export const ALERT_KINDS: readonly AlertKind[] = [
  'subscription','gift-subscription','raid','follow','cheer','donation','reward-redemption','shoutout','ad-break',
];

export type EventStyle = 'soft'|'paper'|'minimal'|'chat-paper'|'phosphor'|'cut-paper'|'ink-wash'|'holo-foil'|'editorial-print';
export type EventAccent = 'theme'|'mint'|'amber'|'rose'|'violet'|'monochrome';
export type EventFamily = 'system'|'rounded'|'mono'|'serif';
export type EventEntrance =
  'rise'|'pop'|'sweep'|'unfold'|'flip'|'spring'|
  'blur-focus'|'curtain-wipe'|'glitch-split'|'dissolve'|'split-flap'|'fold-collapse'|'none'|'slide'|'slide-right'|'drop'|'scale'|'drift'|'unfurl'|'soft-land'|'wave'|'twist'|'fade'|'spin'|'color-bloom'|'prism-reveal'|'pigment-wash' | SharedVisualEntrance;
export type EventExit =
  'none'|'fade'|'sink'|'shrink'|'flip'|'spring'|
  'blur-out'|'curtain-close'|'glitch-split'|'dissolve'|'split-flap'|'fold-collapse'|'slide-left'|'slide-right'|'float-away'|'tuck'|'wave'|'twist'|'drift'|'spin'|'color-drain'|'prism-dissolve'|'afterglow'|'lift'|'tumble' | SharedVisualExit;

export const EVENT_WIDGET_STYLES: readonly EventStyle[] = ['soft','paper','minimal','chat-paper','phosphor','cut-paper','ink-wash','holo-foil'];
export const EVENT_STYLES: readonly EventStyle[] = [...EVENT_WIDGET_STYLES,'editorial-print'];
export const EVENT_ACCENTS: readonly EventAccent[] = ['theme','mint','amber','rose','violet','monochrome'];
export const EVENT_FAMILIES: readonly EventFamily[] = ['system','rounded','mono','serif'];
export const EVENT_ENTRANCES: readonly EventEntrance[] = [...new Set<EventEntrance>([
  'rise','pop','sweep','unfold','flip','spring',
  'blur-focus','curtain-wipe','glitch-split','dissolve','split-flap','fold-collapse','none','slide','slide-right','drop','scale','drift','unfurl','soft-land','wave','twist','fade','spin','color-bloom','prism-reveal','pigment-wash','iris-open','diagonal-reveal','rubber-stamp',
 ...SHARED_VISUAL_ENTRANCES])];
export const EVENT_EXITS: readonly EventExit[] = [...new Set<EventExit>([
  'none','fade','sink','shrink','flip','spring',
  'blur-out','curtain-close','glitch-split','dissolve','split-flap','fold-collapse','slide-left','slide-right','float-away','tuck','wave','twist','drift','spin','color-drain','prism-dissolve','afterglow','lift','tumble','iris-close','diagonal-wipe','rubber-peel',
 ...SHARED_VISUAL_EXITS])];

/** Settings that a type or tier override may replace. Base values come from
 * the Events options; tier rules inherit the matching kind rule first. */
export interface EventVisualSettings {
  style: EventStyle;
  accent: EventAccent;
  fontFamily: EventFamily;
  motion: EventEntrance;
  motionMs: number;
  exit: EventExit;
  exitMs: number;
  fontSize: number;
  sound:EventSound;
  durationMs:number;
}
export interface EventOverride {
  kind: AlertKind;
  /** Optional normalized tier, for example 1/2/3, prime, or a member level name. */
  tier?: string;
  /** Kind-specific minimum: bits, raid viewers, gifted subscriptions or Kicks. */
  minCount?:number;
  settings: Partial<EventVisualSettings>;
}
export const EVENT_VISUAL_DEFAULT: EventVisualSettings = {
  style: 'soft', accent: 'theme', fontFamily: 'system', motion: 'rise',
  motionMs: 340, exit: 'fade', exitMs: 300, fontSize: 36, sound:'off',durationMs:6000,
};
const SETTING_KEYS = new Set<keyof EventVisualSettings>(Object.keys(EVENT_VISUAL_DEFAULT) as (keyof EventVisualSettings)[]);
export const MAX_OVERRIDES = 12;
export const EVENT_THRESHOLD_UNITS:Partial<Record<AlertKind,string>>={
  cheer:'bits',raid:'viewers','gift-subscription':'gifted subscriptions',donation:'Kicks',
};

const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';
const number = (value: unknown, min: number, max: number): number|undefined => {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : undefined;
};
/** Tier keys are compared case-insensitively. Twitch's 1000/2000/3000 tiers
 * become 1/2/3; other provider level names stay readable. */
export function normalizeEventTier(value: unknown): string {
  const raw = text(value, 32).toLocaleLowerCase();
  if (/^\d+$/.test(raw)) {
    const map: Record<string,string> = {'1000':'1','2000':'2','3000':'3'};
    return map[raw] ?? raw;
  }
  return raw.replace(/\s+/g,' ');
}

/** Bounded, presentation-only parser. Invalid entries are dropped rather than
 * breaking an otherwise valid Events URL or preset. */
export function parseEventOverrides(input: unknown): EventOverride[] {
  let parsed: unknown = input;
  if (typeof input === 'string') {
    const raw = input.trim();
    if (!raw) return [];
    try { parsed = JSON.parse(raw); } catch { return []; }
  }
  if (!Array.isArray(parsed)) return [];
  const result: EventOverride[] = [];
  for (const item of parsed.slice(0, MAX_OVERRIDES)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const value = item as Record<string, unknown>;
    const kind = text(value.kind, 32) as AlertKind;
    if (!ALERT_KINDS.includes(kind)) continue;
    const tier = normalizeEventTier(value.tier);
    const minCount=value.minCount;
    if(minCount!==undefined&&(!Object.hasOwn(EVENT_THRESHOLD_UNITS,kind)||
      typeof minCount!=='number'||!Number.isSafeInteger(minCount)||minCount<0))continue;
    const settings: Partial<EventVisualSettings> = {};
    const source = value.settings;
    if (source && typeof source === 'object' && !Array.isArray(source)) {
      const record = source as Record<string, unknown>;
      for (const key of SETTING_KEYS) {
        if (!(key in record)) continue;
        const raw = record[key];
        if (key === 'style' && EVENT_STYLES.includes(raw as EventStyle)) settings.style = raw as EventStyle;
        else if (key === 'accent' && EVENT_ACCENTS.includes(raw as EventAccent)) settings.accent = raw as EventAccent;
        else if (key === 'fontFamily' && EVENT_FAMILIES.includes(raw as EventFamily)) settings.fontFamily = raw as EventFamily;
        else if (key === 'motion' && EVENT_ENTRANCES.includes(raw as EventEntrance)) settings.motion = raw as EventEntrance;
        else if (key === 'exit' && EVENT_EXITS.includes(raw as EventExit)) settings.exit = raw as EventExit;
        else if (key === 'sound' && EVENT_SOUNDS.includes(raw as EventSound)) settings.sound=raw as EventSound;
        else if (key === 'motionMs') { const value = number(raw, 100, 1500); if (value !== undefined) settings.motionMs = value; }
        else if (key === 'exitMs') { const value = number(raw, 100, 1500); if (value !== undefined) settings.exitMs = value; }
        else if (key === 'durationMs') { const value = number(raw, 250, 30000); if (value !== undefined) settings.durationMs = value; }
        else if (key === 'fontSize') { const value = number(raw, 16, 80); if (value !== undefined) settings.fontSize = value; }
      }
    }
    result.push({ kind, ...(tier ? { tier } : {}), ...(typeof minCount==='number'?{minCount}:{}), settings });
  }
  return result;
}
export function serializeEventOverrides(overrides: readonly EventOverride[]): string {
  const parsed = parseEventOverrides(overrides);
  return parsed.length ? JSON.stringify(parsed) : '';
}

/** Layer base, kind, highest qualifying kind threshold, exact tier, then highest tier threshold. Later ties win. */
export function resolveEventVisual(
  base: EventVisualSettings,
  overrides: readonly EventOverride[],
  kind: AlertKind,
  tier?: string,
  count?:number,
): EventVisualSettings {
  let kindRule: EventOverride|undefined;
  let tierRule: EventOverride|undefined;
  let kindThreshold:EventOverride|undefined,tierThreshold:EventOverride|undefined;
  const wanted = normalizeEventTier(tier);
  for (const override of overrides) {
    if (override.kind !== kind) continue;
    const ruleTier = normalizeEventTier(override.tier);
    if(ruleTier&&ruleTier!==wanted)continue;
    if(override.minCount!==undefined){
      if(!Object.hasOwn(EVENT_THRESHOLD_UNITS,kind)||!Number.isSafeInteger(count)||count!<override.minCount)continue;
      if(ruleTier){if(override.minCount>=(tierThreshold?.minCount??-1))tierThreshold=override;}
      else if(override.minCount>=(kindThreshold?.minCount??-1))kindThreshold=override;
    }else if(!ruleTier)kindRule=override;
    else tierRule=override;
  }
  return kindRule || tierRule || kindThreshold || tierThreshold
    ? { ...base, ...kindRule?.settings,...kindThreshold?.settings, ...tierRule?.settings,...tierThreshold?.settings }
    : base;
}

export interface EventOverridePreset {
  readonly id:string;
  readonly name:string;
  readonly description:string;
  readonly overrides:readonly EventOverride[];
}

/** Curated type, tier and threshold override ladders (each <= MAX_OVERRIDES). */
export const EVENT_OVERRIDE_PRESETS:readonly EventOverridePreset[]=Object.freeze([
  Object.freeze({
    id:'tiered-celebration-ladder',
    name:'Tiered Celebration Ladder',
    description:'Escalates subscriptions by tier (1/2/3/prime) and cheers, raids and gifts by threshold with modern chimes.',
    overrides:Object.freeze<EventOverride[]>([
      {kind:'subscription',tier:'1',settings:{style:'soft',accent:'mint',motion:'rise',sound:'marimba',durationMs:5000}},
      {kind:'subscription',tier:'prime',settings:{style:'paper',accent:'amber',motion:'unfold',sound:'glass-chord',durationMs:6000}},
      {kind:'subscription',tier:'2',settings:{style:'ink-wash',accent:'rose',motion:'color-bloom',sound:'marimba',fontSize:40,durationMs:7000}},
      {kind:'subscription',tier:'3',settings:{style:'holo-foil',accent:'violet',motion:'prism-reveal',exit:'afterglow',sound:'sparkle',fontSize:46,durationMs:9000}},
      {kind:'cheer',minCount:100,settings:{style:'soft',accent:'mint',motion:'pop',sound:'pluck',durationMs:5000}},
      {kind:'cheer',minCount:1000,settings:{style:'ink-wash',accent:'amber',motion:'spring',sound:'glass-chord',fontSize:42,durationMs:7500}},
      {kind:'cheer',minCount:5000,settings:{style:'holo-foil',accent:'rose',motion:'prism-reveal',exit:'afterglow',sound:'fanfare',fontSize:50,durationMs:11000}},
      {kind:'raid',minCount:10,settings:{style:'cut-paper',accent:'amber',motion:'sweep',sound:'marimba',fontSize:40,durationMs:7000}},
      {kind:'raid',minCount:50,settings:{style:'holo-foil',accent:'violet',motion:'rubber-stamp',exit:'afterglow',sound:'fanfare',fontSize:48,durationMs:12000}},
      {kind:'gift-subscription',minCount:5,settings:{style:'chat-paper',accent:'rose',motion:'unfurl',sound:'sparkle',fontSize:42,durationMs:8000}},
      {kind:'gift-subscription',minCount:20,settings:{style:'holo-foil',accent:'violet',motion:'color-bloom',exit:'prism-dissolve',sound:'fanfare',fontSize:48,durationMs:12000}},
    ]),
  }),
  Object.freeze({
    id:'tactile-material-suite',
    name:'Tactile Material Suite',
    description:'Assigns each social alert kind its own distinct material surface, typeface and motion signature.',
    overrides:Object.freeze<EventOverride[]>([
      {kind:'subscription',settings:{style:'chat-paper',accent:'amber',fontFamily:'rounded',motion:'unfold',exit:'tuck',sound:'marimba'}},
      {kind:'gift-subscription',settings:{style:'cut-paper',accent:'rose',fontFamily:'rounded',motion:'rubber-stamp',exit:'rubber-peel',sound:'sparkle'}},
      {kind:'raid',settings:{style:'holo-foil',accent:'violet',fontFamily:'rounded',motion:'prism-reveal',exit:'afterglow',sound:'fanfare',durationMs:9000}},
      {kind:'cheer',settings:{style:'phosphor',accent:'mint',fontFamily:'mono',motion:'glitch-split',exit:'dissolve',sound:'arcade'}},
      {kind:'donation',settings:{style:'cut-paper',accent:'amber',fontFamily:'serif',motion:'soft-land',exit:'float-away',sound:'glass-chord',durationMs:8000}},
      {kind:'follow',settings:{style:'minimal',accent:'mint',fontFamily:'system',motion:'fade',exit:'fade',sound:'pluck',durationMs:4000}},
      {kind:'reward-redemption',settings:{style:'paper',accent:'rose',fontFamily:'serif',motion:'split-flap',exit:'fold-collapse',sound:'lo-fi'}},
      {kind:'shoutout',settings:{style:'ink-wash',accent:'violet',fontFamily:'serif',motion:'pigment-wash',exit:'color-drain',sound:'bell',durationMs:7000}},
      {kind:'ad-break',settings:{style:'soft',accent:'monochrome',fontFamily:'mono',motion:'curtain-wipe',exit:'curtain-close',sound:'off',durationMs:4500}},
    ]),
  }),
  Object.freeze({
    id:'high-traffic-quiet-tiers',
    name:'High-Traffic Quiet Tiers',
    description:'Keeps routine follows, ads and small cheers brief and quiet while elevating major raids, gifts and Kicks.',
    overrides:Object.freeze<EventOverride[]>([
      {kind:'follow',settings:{style:'minimal',accent:'monochrome',motion:'fade',exit:'fade',fontSize:26,sound:'off',durationMs:3000}},
      {kind:'ad-break',settings:{style:'soft',accent:'monochrome',motion:'none',exit:'fade',fontSize:26,sound:'off',durationMs:4000}},
      {kind:'cheer',minCount:100,settings:{style:'phosphor',accent:'mint',motion:'rise',sound:'soft',fontSize:32,durationMs:4500}},
      {kind:'cheer',minCount:1000,settings:{style:'holo-foil',accent:'amber',motion:'prism-reveal',sound:'sparkle',fontSize:44,durationMs:8500}},
      {kind:'raid',minCount:25,settings:{style:'holo-foil',accent:'violet',motion:'rubber-stamp',exit:'afterglow',sound:'fanfare',fontSize:46,durationMs:10000}},
      {kind:'gift-subscription',minCount:5,settings:{style:'cut-paper',accent:'rose',motion:'pop',exit:'tuck',sound:'marimba',fontSize:42,durationMs:9000}},
      {kind:'donation',minCount:500,settings:{style:'holo-foil',accent:'amber',motion:'color-bloom',exit:'afterglow',sound:'glass-chord',fontSize:44,durationMs:10000}},
    ]),
  }),
]);
