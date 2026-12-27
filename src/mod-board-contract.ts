import {parseApprovedEmoteSource} from '@myrqyry/chatbus/browser';
import {safeColor} from './renderers';

export const MOD_BOARD_VERSION = 1 as const;
export const MAX_BOARD_ITEMS = 24;
export const MAX_BOARD_TEXT = 280;
export const MAX_BOARD_URL = 2048;
export const MAX_BOARD_AUTHOR = 32;
export const MAX_BOARD_TOMBSTONES = 64;

export type BoardFormat = 'landscape' | 'portrait';
export type BoardRole = 'viewer' | 'mod' | 'host';
export type BoardFont = 'system' | 'rounded' | 'mono' | 'serif';

export const MOD_BOARD_FONT_STACKS: Record<BoardFont, string> = {
  system: "'Segoe UI', 'Inter', system-ui, -apple-system, sans-serif",
  rounded: "'Nunito', 'Quicksand', 'Segoe UI Rounded', ui-rounded, system-ui, sans-serif",
  mono: "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, monospace",
  serif: "Georgia, 'Iowan Old Style', 'Palatino Linotype', ui-serif, serif",
};

interface BaseBoardItem {
  id: string;
  /** Normalized 0..100 stage percentages (top-left anchor). */
  x: number;
  y: number;
  /** Normalized 4..90 width percentage of canvas. */
  width: number;
  /** Optional normalized 4..90 height percentage (images omit to preserve aspect ratio). */
  height?: number;
  /** Degrees in -180..180. */
  rotation: number;
  /** 0.1..1 */
  opacity: number;
  /** Dense 1..N stacking order. */
  zIndex: number;
  /** When true, only the streamer host may move, edit, or delete this item. */
  locked?: boolean;
  /** Display-only moderator label (never an auth identity). */
  author: string;
  /** Deterministic LWW tie-breaker sender ID. */
  actorId: string;
  /** Monotonic/wall timestamp in ms for LWW ordering. */
  updatedAt: number;
}

export interface TextBoardItem extends BaseBoardItem {
  kind: 'text';
  text: string;
  /** Percentage of canvas min dimension (1.5..12 cqmin). */
  fontSize: number;
  fontFamily: BoardFont;
  color: string;
  background?: string;
  align: 'left' | 'center' | 'right';
}

export interface ImageBoardItem extends BaseBoardItem {
  kind: 'image';
  url: string;
  alt: string;
}

export type BoardItem = TextBoardItem | ImageBoardItem;

export interface ModBoardState {
  version: typeof MOD_BOARD_VERSION;
  revision: number;
  epoch: number;
  format: BoardFormat;
  /** When true, only the streamer host may mutate the board. */
  frozen: boolean;
  /** Defaults to false: only approved Chatbus emote CDNs allowed (prevents OBS IP leaks). */
  allowExternalImages: boolean;
  items: BoardItem[];
  /** Bounded deletion timestamps (id -> deletedAt) for LWW convergence. */
  tombstones?: Record<string, number>;
}

export type ModBoardCommand =
  | {type: 'upsert'; item: BoardItem}
  | {type: 'move'; id: string; x: number; y: number; width?: number; height?: number; rotation?: number; updatedAt?: number}
  | {type: 'bring-front'; id: string; updatedAt?: number}
  | {type: 'remove'; id: string; deletedAt?: number}
  | {type: 'clear'; clearedAt?: number}
  | {type: 'set-frozen'; frozen: boolean}
  | {type: 'set-format'; format: BoardFormat}
  | {type: 'set-image-policy'; allowExternalImages: boolean}
  | {type: 'set-locked'; id: string; locked: boolean};

export type ModBoardServerPacket =
  | {type: 'snapshot'; state: ModBoardState; role: BoardRole}
  | {type: 'patch'; revision: number; role: 'mod' | 'host'; command: ModBoardCommand; senderId?: string; seq?: number}
  | {type: 'heartbeat'; version: 1}
  | {type: 'revoked'; reason: string}
  | {type: 'error'; message: string};

export type ModBoardClientPacket =
  | {type: 'auth'; roomId: string; role: BoardRole; token: string; actorId?: string}
  | {type: 'command'; command: ModBoardCommand; seq?: number}
  | {type: 'resync'};

export interface BoardValidationOptions {
  /** Allow http://127.0.0.1 and http://localhost image URLs when allowExternalImages is true (tests/local dev). */
  allowLocalHttp?: boolean;
  /** Optional custom approved-emote predicate (defaults to Chatbus parseApprovedEmoteSource). */
  isApprovedEmoteUrl?: (url: string) => boolean;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const finite = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : fallback;
const cleanSingleLine = (v: unknown, max: number) =>
  typeof v === 'string'
    ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
    : '';
const cleanMultiline = (v: unknown, max: number) =>
  typeof v === 'string'
    ? v
        .replace(/\r\n?/g, '\n')
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
        .split('\n')
        .slice(0, 8)
        .join('\n')
        .trim()
        .slice(0, max)
    : '';
const validId = (v: unknown): string | null =>
  typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : null;
const validTimestamp = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : fallback;

/** Validates image URLs against room policy. By default (allowExternalImages=false),
 * only Chatbus-approved emote CDNs pass so remote mods cannot probe OBS's home IP. */
export function safeBoardImageUrl(
  value: unknown,
  allowExternalImages = false,
  options: BoardValidationOptions = {},
): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_BOARD_URL) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return undefined;
  }
  if (parsed.username || parsed.password) return undefined;

  if (!allowExternalImages) {
    const approved = options.isApprovedEmoteUrl
      ? options.isApprovedEmoteUrl(parsed.href)
      : parseApprovedEmoteSource(parsed.href) !== null;
    return approved ? parsed.href : undefined;
  }

  if (parsed.protocol === 'https:') return parsed.href;
  if (
    options.allowLocalHttp &&
    parsed.protocol === 'http:' &&
    (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost')
  ) {
    return parsed.href;
  }
  return undefined;
}

/** Compact item stacking order into dense 1..N integers so bring-front never hits a ceiling. */
export function compactBoardZOrder(items: readonly BoardItem[]): BoardItem[] {
  return items
    .map((item, index) => ({item, index}))
    .sort((a, b) => a.item.zIndex - b.item.zIndex || a.index - b.index)
    .map(({item}, index) => (item.zIndex === index + 1 ? item : {...item, zIndex: index + 1}));
}

function pruneTombstones(raw: Record<string, number> | undefined): Record<string, number> | undefined {
  if (!raw) return undefined;
  const entries = Object.entries(raw)
    .filter(([id, ts]) => validId(id) !== null && Number.isSafeInteger(ts) && ts >= 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_BOARD_TOMBSTONES);
  return entries.length ? Object.fromEntries(entries) : undefined;
}

export function normalizeBoardItem(
  raw: unknown,
  allowExternalImages = false,
  options: BoardValidationOptions = {},
  now = Date.now(),
): BoardItem | null {
  if (!isRecord(raw)) return null;
  const id = validId(raw.id);
  if (!id) return null;

  const width = finite(raw.width, 24, 4, 90);
  const height = raw.height === undefined ? undefined : finite(raw.height, 20, 4, 90);
  const x = finite(raw.x, 10, 0, 100 - width);
  const y = finite(raw.y, 10, 0, height !== undefined ? 100 - height : 96);
  const actorId = validId(raw.actorId) ?? 'anon';
  const base: BaseBoardItem = {
    id,
    x,
    y,
    width,
    ...(height !== undefined ? {height} : {}),
    rotation: finite(raw.rotation, 0, -180, 180),
    opacity: finite(raw.opacity, 1, 0.1, 1),
    zIndex: typeof raw.zIndex === 'number' && Number.isSafeInteger(raw.zIndex) ? clamp(raw.zIndex, 1, 10000) : 1,
    ...(raw.locked === true ? {locked: true} : {}),
    author: cleanSingleLine(raw.author, MAX_BOARD_AUTHOR) || 'Mod',
    actorId,
    updatedAt: validTimestamp(raw.updatedAt, now),
  };

  if (raw.kind === 'text') {
    const text = cleanMultiline(raw.text, MAX_BOARD_TEXT);
    if (!text) return null;
    const fontFamily: BoardFont =
      raw.fontFamily === 'rounded' || raw.fontFamily === 'mono' || raw.fontFamily === 'serif'
        ? raw.fontFamily
        : 'system';
    const align = raw.align === 'center' || raw.align === 'right' ? raw.align : 'left';
    const background = typeof raw.background === 'string' ? safeColor(raw.background) : undefined;
    return {
      ...base,
      kind: 'text',
      text,
      fontSize: finite(raw.fontSize, 3.6, 1.5, 12),
      fontFamily,
      color: (typeof raw.color === 'string' && safeColor(raw.color)) || '#ffffff',
      ...(background ? {background} : {}),
      align,
    };
  }

  if (raw.kind === 'image') {
    const url = safeBoardImageUrl(raw.url, allowExternalImages, options);
    if (!url) return null;
    return {
      ...base,
      kind: 'image',
      url,
      alt: cleanSingleLine(raw.alt, 120) || 'Board image',
    };
  }

  return null;
}

export function createEmptyBoardState(
  format: BoardFormat = 'landscape',
  allowExternalImages = false,
  epoch = 1,
): ModBoardState {
  return {
    version: MOD_BOARD_VERSION,
    revision: 0,
    epoch,
    format,
    frozen: false,
    allowExternalImages,
    items: [],
  };
}

export function normalizeBoardState(
  raw: unknown,
  options: BoardValidationOptions = {},
): ModBoardState | null {
  if (!isRecord(raw) || raw.version !== MOD_BOARD_VERSION || !Array.isArray(raw.items)) return null;
  const allowExternalImages = raw.allowExternalImages === true;
  const seen = new Set<string>();
  const items: BoardItem[] = [];
  for (const entry of raw.items) {
    if (items.length >= MAX_BOARD_ITEMS) break;
    const item = normalizeBoardItem(entry, allowExternalImages, options);
    if (item && !seen.has(item.id)) {
      seen.add(item.id);
      items.push(item);
    }
  }
  const tombstones = isRecord(raw.tombstones)
    ? pruneTombstones(raw.tombstones as Record<string, number>)
    : undefined;
  return {
    version: MOD_BOARD_VERSION,
    revision: typeof raw.revision === 'number' && Number.isSafeInteger(raw.revision) && raw.revision >= 0
      ? raw.revision
      : 0,
    epoch: typeof raw.epoch === 'number' && Number.isSafeInteger(raw.epoch) && raw.epoch >= 1
      ? raw.epoch
      : 1,
    format: raw.format === 'portrait' ? 'portrait' : 'landscape',
    frozen: raw.frozen === true,
    allowExternalImages,
    items: compactBoardZOrder(items),
    ...(tombstones ? {tombstones} : {}),
  };
}

/** Pure, deterministic reducer shared by servers, hosts, mods, and OBS viewers. */
export function applyBoardCommand(
  state: ModBoardState,
  command: ModBoardCommand,
  actorRole: BoardRole,
  options: BoardValidationOptions = {},
  now = Date.now(),
): ModBoardState | null {
  if (actorRole === 'viewer' || !isRecord(command) || typeof command.type !== 'string') return null;

  if (command.type === 'set-frozen') {
    if (actorRole !== 'host' || typeof command.frozen !== 'boolean') return null;
    return {...state, revision: state.revision + 1, frozen: command.frozen};
  }

  if (command.type === 'set-format') {
    if (actorRole !== 'host' || (command.format !== 'landscape' && command.format !== 'portrait')) return null;
    return {...state, revision: state.revision + 1, format: command.format};
  }

  if (command.type === 'set-image-policy') {
    if (actorRole !== 'host' || typeof command.allowExternalImages !== 'boolean') return null;
    const nextAllow = command.allowExternalImages;
    const filtered = nextAllow
      ? state.items
      : state.items.filter(item =>
          item.kind !== 'image' || safeBoardImageUrl(item.url, false, options) !== undefined,
        );
    return {
      ...state,
      revision: state.revision + 1,
      allowExternalImages: nextAllow,
      items: compactBoardZOrder(filtered),
    };
  }

  if (command.type === 'set-locked') {
    if (actorRole !== 'host' || typeof command.locked !== 'boolean') return null;
    const target = state.items.find(item => item.id === command.id);
    if (!target) return null;
    const items = state.items.map(item => {
      if (item.id !== command.id) return item;
      const next = {...item, updatedAt: Math.max(item.updatedAt + 1, now)};
      if (command.locked) next.locked = true;
      else delete next.locked;
      return next;
    });
    return {...state, revision: state.revision + 1, items};
  }

  if (state.frozen && actorRole !== 'host') return null;

  if (command.type === 'clear') {
    const clearedAt = validTimestamp(command.clearedAt, now);
    const nextTombstones: Record<string, number> = {...state.tombstones};
    for (const item of state.items) {
      if (item.locked && actorRole !== 'host') continue;
      nextTombstones[item.id] = Math.max(nextTombstones[item.id] ?? 0, Math.max(item.updatedAt + 1, clearedAt));
    }
    const surviving = actorRole === 'host' ? [] : state.items.filter(item => item.locked === true);
    const tombstones = pruneTombstones(nextTombstones);
    return {
      ...state,
      revision: state.revision + 1,
      items: compactBoardZOrder(surviving),
      ...(tombstones ? {tombstones} : {}),
    };
  }

  if (command.type === 'remove') {
    const existing = state.items.find(item => item.id === command.id);
    if (!existing || (existing.locked && actorRole !== 'host')) return null;
    const deletedAt = validTimestamp(command.deletedAt, Math.max(existing.updatedAt + 1, now));
    const tombstones = pruneTombstones({
      ...state.tombstones,
      [existing.id]: Math.max(state.tombstones?.[existing.id] ?? 0, deletedAt),
    });
    return {
      ...state,
      revision: state.revision + 1,
      items: compactBoardZOrder(state.items.filter(item => item.id !== command.id)),
      ...(tombstones ? {tombstones} : {}),
    };
  }

  if (command.type === 'bring-front') {
    const target = state.items.find(item => item.id === command.id);
    if (!target || (target.locked && actorRole !== 'host')) return null;
    const updatedAt = validTimestamp(command.updatedAt, Math.max(target.updatedAt, now));
    const rest = state.items.filter(item => item.id !== command.id);
    const ordered = compactBoardZOrder([
      ...rest,
      {...target, zIndex: rest.length + 10, updatedAt},
    ]);
    return {...state, revision: state.revision + 1, items: ordered};
  }

  if (command.type === 'move') {
    const target = state.items.find(item => item.id === command.id);
    if (!target || (target.locked && actorRole !== 'host')) return null;
    const width = command.width !== undefined ? finite(command.width, target.width, 4, 90) : target.width;
    const height = command.height !== undefined
      ? finite(command.height, target.height ?? 20, 4, 90)
      : target.height;
    const x = finite(command.x, target.x, 0, 100 - width);
    const y = finite(command.y, target.y, 0, height !== undefined ? 100 - height : 96);
    const rotation = command.rotation !== undefined
      ? finite(command.rotation, target.rotation, -180, 180)
      : target.rotation;
    const updatedAt = validTimestamp(command.updatedAt, Math.max(target.updatedAt, now));
    return {
      ...state,
      revision: state.revision + 1,
      items: state.items.map(item =>
        item.id === command.id
          ? {...item, x, y, width, ...(height !== undefined ? {height} : {}), rotation, updatedAt}
          : item,
      ),
    };
  }

  if (command.type === 'upsert') {
    const normalized = normalizeBoardItem(command.item, state.allowExternalImages, options, now);
    if (!normalized) return null;
    const existing = state.items.find(item => item.id === normalized.id);
    if (existing?.locked && actorRole !== 'host') return null;
    if (!existing && state.items.length >= MAX_BOARD_ITEMS) return null;

    const nextItem: BoardItem = actorRole === 'host'
      ? normalized
      : existing?.locked
        ? {...normalized, locked: true}
        : (() => {
            const copy = {...normalized};
            delete copy.locked;
            return copy;
          })();

    const items = existing
      ? compactBoardZOrder(state.items.map(item =>
          item.id === nextItem.id ? {...nextItem, zIndex: existing.zIndex} : item,
        ))
      : compactBoardZOrder([...state.items, {...nextItem, zIndex: state.items.length + 10}]);

    let tombstones = state.tombstones;
    if (tombstones && nextItem.id in tombstones && nextItem.updatedAt > tombstones[nextItem.id]!) {
      const copy = {...tombstones};
      delete copy[nextItem.id];
      tombstones = pruneTombstones(copy);
    }

    return {
      ...state,
      revision: state.revision + 1,
      items,
      ...(tombstones ? {tombstones} : {}),
    };
  }

  return null;
}

/** Deterministic per-item LWW merge for reconnect recovery or unordered delivery. */
export function mergeBoardStates(
  local: ModBoardState,
  incoming: ModBoardState,
  options: BoardValidationOptions = {},
): ModBoardState {
  if (incoming.epoch > local.epoch) return incoming;
  if (incoming.epoch < local.epoch) return local;

  const meta = incoming.revision >= local.revision ? incoming : local;
  const mergedTombstones: Record<string, number> = {...local.tombstones};
  for (const [id, ts] of Object.entries(incoming.tombstones ?? {})) {
    mergedTombstones[id] = Math.max(mergedTombstones[id] ?? 0, ts);
  }

  const byId = new Map<string, BoardItem>();
  const consider = (item: BoardItem) => {
    const deletedAt = mergedTombstones[item.id];
    if (deletedAt !== undefined && deletedAt >= item.updatedAt) return;
    if (item.kind === 'image' && safeBoardImageUrl(item.url, meta.allowExternalImages, options) === undefined) return;
    const prev = byId.get(item.id);
    if (!prev) {
      byId.set(item.id, item);
      return;
    }
    const incomingWins =
      item.updatedAt > prev.updatedAt ||
      (item.updatedAt === prev.updatedAt && item.actorId > prev.actorId);
    if (incomingWins) byId.set(item.id, item);
  };

  for (const item of local.items) consider(item);
  for (const item of incoming.items) consider(item);

  const items = compactBoardZOrder(
    Array.from(byId.values())
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_BOARD_ITEMS),
  );
  const tombstones = pruneTombstones(mergedTombstones);

  return {
    version: MOD_BOARD_VERSION,
    revision: Math.max(local.revision, incoming.revision),
    epoch: meta.epoch,
    format: meta.format,
    frozen: meta.frozen,
    allowExternalImages: meta.allowExternalImages,
    items,
    ...(tombstones ? {tombstones} : {}),
  };
}

/** Bounded per-sender monotonic sequence gate blocking duplicate/replayed commands. */
export function createSequenceGate(maxSenders = 128) {
  const seen = new Map<string, number>();
  return {
    accept(senderId: string, seq: number): boolean {
      if (!senderId || !Number.isSafeInteger(seq) || seq < 1) return false;
      const last = seen.get(senderId);
      if (last !== undefined && seq <= last) return false;
      if (seen.has(senderId)) seen.delete(senderId);
      seen.set(senderId, seq);
      if (seen.size > maxSenders) {
        const oldest = seen.keys().next().value;
        if (oldest !== undefined) seen.delete(oldest);
      }
      return true;
    },
    reset() {
      seen.clear();
    },
  };
}

/** Generate an unambiguous 8-character share code (32-char alphabet -> zero modulo bias). */
export function generateShareCode(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 8; i++) {
    if (i === 4) code += '-';
    code += alphabet[bytes[i]! & 31]!;
  }
  return code;
}

export function randomTokenHex(byteCount = 16): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

export function normalizeShareCode(raw: string): string {
  const clean = raw.toUpperCase().replace(/[^2-9A-HJ-NP-Z]/g, '').slice(0, 8);
  return clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : '';
}

export function safeRelayBaseUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return null;
  let u: URL;
  try {
    u = new URL(trimmed);
  } catch {
    return null;
  }
  if (u.username || u.password || u.search || u.hash) return null;
  const isLoopback = u.hostname === '127.0.0.1' || u.hostname === 'localhost';
  if (u.protocol === 'https:' || (isLoopback && u.protocol === 'http:')) {
    return (u.origin + u.pathname).replace(/\/+$/, '');
  }
  return null;
}

export interface BoardObsTarget {
  mode: 'local' | 'remote';
  roomId: string;
  viewToken: string;
  relayUrl?: string;
}

export interface BoardModTarget {
  mode: 'local' | 'remote';
  roomId: string;
  modCode: string;
  relayUrl?: string;
  channel?: {platform: 'twitch' | 'kick'; channel: string};
}

const TOKEN_RE = /^[a-f0-9]{16,96}$/i;
const ROOM_RE = /^[a-f0-9]{12,64}$/i;

export function encodeBoardObsHash(target: BoardObsTarget): string {
  const params = new URLSearchParams();
  params.set('board', `${target.mode}.${target.roomId}.${target.viewToken}`);
  if (target.mode === 'remote' && target.relayUrl) params.set('relay', target.relayUrl);
  return '#' + params.toString();
}

export function parseBoardObsHash(hash: string): BoardObsTarget | null {
  if (!hash || hash.length > 1024) return null;
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const raw = params.get('board');
  if (!raw) return null;
  const parts = raw.split('.');
  if (parts.length !== 3) return null;
  const [mode, roomId, viewToken] = parts;
  if ((mode !== 'local' && mode !== 'remote') || !ROOM_RE.test(roomId!) || !TOKEN_RE.test(viewToken!)) {
    return null;
  }
  if (mode === 'remote') {
    const relayUrl = safeRelayBaseUrl(params.get('relay'));
    if (!relayUrl) return null;
    return {mode, roomId: roomId!, viewToken: viewToken!, relayUrl};
  }
  return {mode, roomId: roomId!, viewToken: viewToken!};
}

export function encodeBoardModHash(target: BoardModTarget): string {
  const params = new URLSearchParams();
  params.set('join', `${target.mode}.${target.roomId}.${target.modCode}`);
  if (target.mode === 'remote' && target.relayUrl) params.set('relay', target.relayUrl);
  if (target.channel) params.set('channel', `${target.channel.platform}:${target.channel.channel}`);
  return '#' + params.toString();
}

export function parseBoardModHash(hash: string): BoardModTarget | null {
  if (!hash || hash.length > 1024) return null;
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const raw = params.get('join');
  if (!raw) return null;
  const parts = raw.split('.');
  if (parts.length !== 3) return null;
  const [mode, roomId, rawCode] = parts;
  const modCode = normalizeShareCode(rawCode ?? '');
  if ((mode !== 'local' && mode !== 'remote') || !ROOM_RE.test(roomId!) || !modCode) {
    return null;
  }
  let relayUrl: string | undefined;
  if (mode === 'remote') {
    const valid = safeRelayBaseUrl(params.get('relay'));
    if (!valid) return null;
    relayUrl = valid;
  }
  let channel: BoardModTarget['channel'];
  const rawChannel = params.get('channel');
  if (rawChannel) {
    const idx = rawChannel.indexOf(':');
    const platform = idx > 0 ? rawChannel.slice(0, idx).toLowerCase() : 'twitch';
    const name = (idx > 0 ? rawChannel.slice(idx + 1) : rawChannel).trim();
    if ((platform === 'twitch' || platform === 'kick') && /^[A-Za-z0-9_-]{1,64}$/.test(name)) {
      channel = {platform, channel: name};
    }
  }
  return {
    mode,
    roomId: roomId!,
    modCode,
    ...(relayUrl ? {relayUrl} : {}),
    ...(channel ? {channel} : {}),
  };
}
