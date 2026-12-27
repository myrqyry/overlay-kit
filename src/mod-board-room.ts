import {
  applyBoardCommand,
  createEmptyBoardState,
  createSequenceGate,
  generateShareCode,
  normalizeBoardState,
  normalizeShareCode,
  randomTokenHex,
  type BoardFormat,
  type BoardRole,
  type BoardValidationOptions,
  type ModBoardCommand,
  type ModBoardServerPacket,
  type ModBoardState,
} from './mod-board-contract';

export interface ModBoardRoomRecord {
  id: string;
  hostSecret: string;
  viewToken: string;
  modCode: string;
  state: ModBoardState;
  lastActivity: number;
}

export interface ModBoardAuthRequest {
  roomId: string;
  role: BoardRole;
  token: string;
}

export interface ModBoardRoomOptions {
  validation?: BoardValidationOptions;
  clock?: () => number;
}

const enc = new TextEncoder();

/** Constant-time UTF-8 string equality safe for Cloudflare Workers, browsers, and Node. */
export function constantTimeEqual(a: string, b: string): boolean {
  const left = enc.encode(a);
  const right = enc.encode(b);
  const len = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let i = 0; i < len; i++) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

export function createModBoardRoomRecord(
  options: {
    id?: string;
    format?: BoardFormat;
    allowExternalImages?: boolean;
    now?: number;
  } = {},
): ModBoardRoomRecord {
  return {
    id: options.id && /^[a-f0-9]{12,64}$/i.test(options.id) ? options.id.toLowerCase() : randomTokenHex(12),
    hostSecret: randomTokenHex(32),
    viewToken: randomTokenHex(24),
    modCode: generateShareCode(),
    state: createEmptyBoardState(options.format ?? 'landscape', options.allowExternalImages === true, 1),
    lastActivity: options.now ?? Date.now(),
  };
}

export function restoreModBoardRoomRecord(
  raw: unknown,
  validation?: BoardValidationOptions,
): ModBoardRoomRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.id !== 'string' || !/^[a-f0-9]{12,64}$/i.test(r.id) ||
    typeof r.hostSecret !== 'string' || r.hostSecret.length < 16 ||
    typeof r.viewToken !== 'string' || r.viewToken.length < 16 ||
    typeof r.modCode !== 'string'
  ) {
    return null;
  }
  const modCode = normalizeShareCode(r.modCode);
  const state = normalizeBoardState(r.state, validation);
  if (!modCode || !state) return null;
  return {
    id: r.id.toLowerCase(),
    hostSecret: r.hostSecret,
    viewToken: r.viewToken,
    modCode,
    state,
    lastActivity: typeof r.lastActivity === 'number' && Number.isSafeInteger(r.lastActivity)
      ? r.lastActivity
      : Date.now(),
  };
}

/**
 * Runtime-neutral authoritative room engine shared by Cloudflare Durable Objects
 * and Node WebSocket relays.
 */
export function createModBoardRoomAuthority(
  initial: ModBoardRoomRecord,
  options: ModBoardRoomOptions = {},
) {
  let record: ModBoardRoomRecord = {
    ...initial,
    state: normalizeBoardState(initial.state, options.validation) ?? createEmptyBoardState(),
  };
  const seqGate = createSequenceGate();
  const now = () => (options.clock ? options.clock() : Date.now());

  return {
    get record(): ModBoardRoomRecord {
      return record;
    },
    get state(): ModBoardState {
      return record.state;
    },
    verifyHostSecret(secret: unknown): boolean {
      return typeof secret === 'string' && constantTimeEqual(secret, record.hostSecret);
    },
    authenticate(req: ModBoardAuthRequest): BoardRole | null {
      if (typeof req.roomId !== 'string' || req.roomId.toLowerCase() !== record.id) return null;
      if (typeof req.token !== 'string' || !req.token) return null;
      if (req.role === 'host' && constantTimeEqual(req.token, record.hostSecret)) return 'host';
      if (req.role === 'viewer' && constantTimeEqual(req.token, record.viewToken)) return 'viewer';
      if (req.role === 'mod') {
        const normalized = normalizeShareCode(req.token);
        if (normalized && constantTimeEqual(normalized, record.modCode)) return 'mod';
      }
      return null;
    },
    snapshotPacket(role: BoardRole): ModBoardServerPacket {
      return {type: 'snapshot', state: record.state, role};
    },
    applyCommand(
      role: BoardRole,
      command: ModBoardCommand,
      meta?: {senderId?: string; seq?: number},
    ): ModBoardServerPacket | null {
      if (role !== 'mod' && role !== 'host') return null;
      if (meta?.senderId && typeof meta.seq === 'number' && !seqGate.accept(meta.senderId, meta.seq)) {
        return null;
      }
      const next = applyBoardCommand(record.state, command, role, options.validation, now());
      if (!next) return null;
      record = {
        ...record,
        state: next,
        lastActivity: now(),
      };
      return {
        type: 'patch',
        revision: next.revision,
        role,
        command,
        ...(meta?.senderId ? {senderId: meta.senderId} : {}),
        ...(typeof meta?.seq === 'number' ? {seq: meta.seq} : {}),
      };
    },
    rotateCode(hostSecret: unknown, opts: {allowExternalImages?: boolean} = {}): {
      modCode: string;
      epoch: number;
      allowExternalImages: boolean;
      state: ModBoardState;
    } | null {
      if (!this.verifyHostSecret(hostSecret)) return null;
      let nextState: ModBoardState = {
        ...record.state,
        epoch: record.state.epoch + 1,
        revision: record.state.revision + 1,
      };
      if (typeof opts.allowExternalImages === 'boolean' && opts.allowExternalImages !== nextState.allowExternalImages) {
        const updated = applyBoardCommand(
          nextState,
          {type: 'set-image-policy', allowExternalImages: opts.allowExternalImages},
          'host',
          options.validation,
          now(),
        );
        if (updated) nextState = updated;
      }
      const modCode = generateShareCode();
      seqGate.reset();
      record = {
        ...record,
        modCode,
        state: nextState,
        lastActivity: now(),
      };
      return {
        modCode,
        epoch: nextState.epoch,
        allowExternalImages: nextState.allowExternalImages,
        state: nextState,
      };
    },
  };
}
