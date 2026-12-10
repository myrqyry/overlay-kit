import {EVENT_SOUNDS,type EventSound} from './event-chimes';
export type AlertKind = 'subscription'|'gift-subscription'|'raid'|'follow'|'cheer'|'donation'|'reward-redemption'|'shoutout'|'ad-break';
export const ALERT_KINDS: readonly AlertKind[] = [
  'subscription','gift-subscription','raid','follow','cheer','donation','reward-redemption','shoutout','ad-break',
];

export type EventStyle = 'soft'|'paper'|'minimal'|'chat-paper'|'phosphor'|'cut-paper'|'ink-wash'|'holo-foil';
export type EventAccent = 'theme'|'mint'|'amber'|'rose'|'violet'|'monochrome';
export type EventFamily = 'system'|'rounded'|'mono'|'serif';
export type EventEntrance =
  'rise'|'pop'|'sweep'|'unfold'|'flip'|'spring'|
  'blur-focus'|'curtain-wipe'|'glitch-split'|'dissolve'|'split-flap'|'fold-collapse'|'none'|'slide'|'slide-right'|'drop'|'scale'|'drift'|'unfurl'|'soft-land'|'wave'|'twist'|'fade'|'spin'|'color-bloom'|'prism-reveal'|'pigment-wash' | 'iris-open' | 'diagonal-reveal' | 'rubber-stamp';
export type EventExit =
  'none'|'fade'|'sink'|'shrink'|'flip'|'spring'|
  'blur-out'|'curtain-close'|'glitch-split'|'dissolve'|'split-flap'|'fold-collapse'|'slide-left'|'slide-right'|'float-away'|'tuck'|'wave'|'twist'|'drift'|'spin'|'color-drain'|'prism-dissolve'|'afterglow'|'lift'|'tumble' | 'iris-close' | 'diagonal-wipe' | 'rubber-peel';

export const EVENT_STYLES: readonly EventStyle[] = ['soft','paper','minimal','chat-paper','phosphor','cut-paper','ink-wash','holo-foil'];
export const EVENT_ACCENTS: readonly EventAccent[] = ['theme','mint','amber','rose','violet','monochrome'];
export const EVENT_FAMILIES: readonly EventFamily[] = ['system','rounded','mono','serif'];
export const EVENT_ENTRANCES: readonly EventEntrance[] = [
  'rise','pop','sweep','unfold','flip','spring',
  'blur-focus','curtain-wipe','glitch-split','dissolve','split-flap','fold-collapse','none','slide','slide-right','drop','scale','drift','unfurl','soft-land','wave','twist','fade','spin','color-bloom','prism-reveal','pigment-wash','iris-open','diagonal-reveal','rubber-stamp',
];
export const EVENT_EXITS: readonly EventExit[] = [
  'none','fade','sink','shrink','flip','spring',
  'blur-out','curtain-close','glitch-split','dissolve','split-flap','fold-collapse','slide-left','slide-right','float-away','tuck','wave','twist','drift','spin','color-drain','prism-dissolve','afterglow','lift','tumble','iris-close','diagonal-wipe','rubber-peel',
];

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
