import {
  RELAY_HANDSHAKE_TIMEOUT_MS,
  RELAY_HEARTBEAT_INTERVAL_MS,
  RELAY_HEARTBEAT_TIMEOUT_MS,
  RELAY_HEARTBEAT_VERSION,
} from './relay-heartbeat';
import {
  applyBoardCommand,
  createEmptyBoardState,
  createSequenceGate,
  generateShareCode,
  normalizeBoardState,
  normalizeShareCode,
  randomTokenHex,
  safeRelayBaseUrl,
  type BoardFormat,
  type BoardRole,
  type BoardValidationOptions,
  type ModBoardCommand,
  type ModBoardServerPacket,
  type ModBoardState,
} from './mod-board-contract';

export type ModBoardConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'revoked'
  | 'error';

export interface ModBoardClient {
  send(command: ModBoardCommand): boolean;
  resync(): void;
  state(): ModBoardState;
  dispose(): void;
}

export interface RemoteRoomCredentials {
  roomId: string;
  hostSecret: string;
  viewToken: string;
  modCode: string;
  epoch: number;
  allowExternalImages: boolean;
}

export interface LocalBoardHostOptions {
  roomId: string;
  viewToken: string;
  modCode: string;
  initialState?: ModBoardState;
  validation?: BoardValidationOptions;
  onState: (state: ModBoardState) => void;
  onStatus?: (status: ModBoardConnectionStatus, detail?: string) => void;
}

type LocalWireFrame =
  | {type: 'join'; role: 'viewer' | 'mod'; token: string; actorId: string}
  | {type: 'command'; role: 'mod'; token: string; actorId: string; seq: number; command: ModBoardCommand}
  | {type: 'snapshot'; state: ModBoardState; targetActorId?: string}
  | {type: 'patch'; revision: number; role: 'mod' | 'host'; command: ModBoardCommand; senderId: string; seq: number}
  | {type: 'revoked'; reason: string; targetActorId?: string; targetRole?: 'mod' | 'viewer'};

const localChannelName = (roomId: string) => `overlay-kit-mod-board-v1:${roomId}`;

/** Authoritative same-browser host using BroadcastChannel (zero server required). */
export function createLocalModBoardHost(options: LocalBoardHostOptions) {
  let state = options.initialState
    ? (normalizeBoardState(options.initialState, options.validation) ?? createEmptyBoardState())
    : createEmptyBoardState();
  let modCode = normalizeShareCode(options.modCode) || generateShareCode();
  const hostActorId = 'host-' + randomTokenHex(6);
  const seqGate = createSequenceGate();
  let hostSeq = 0;
  let disposed = false;

  const channel = typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel(localChannelName(options.roomId))
    : null;

  const post = (frame: LocalWireFrame) => {
    if (!disposed) channel?.postMessage(frame);
  };

  if (channel) {
    channel.onmessage = ({data}) => {
      if (disposed || !data || typeof data !== 'object') return;
      const frame = data as Partial<LocalWireFrame>;
      if (frame.type === 'join' && typeof frame.actorId === 'string' && typeof frame.token === 'string') {
        if (frame.role === 'viewer' && frame.token === options.viewToken) {
          post({type: 'snapshot', state, targetActorId: frame.actorId});
          return;
        }
        if (frame.role === 'mod' && normalizeShareCode(frame.token) === modCode) {
          post({type: 'snapshot', state, targetActorId: frame.actorId});
          return;
        }
        post({type: 'revoked', reason: 'Invalid or rotated code', targetActorId: frame.actorId});
        return;
      }

      if (
        frame.type === 'command' &&
        frame.role === 'mod' &&
        typeof frame.token === 'string' &&
        typeof frame.actorId === 'string' &&
        typeof frame.seq === 'number' &&
        frame.command
      ) {
        if (normalizeShareCode(frame.token) !== modCode) {
          post({type: 'revoked', reason: 'Moderator code rotated by streamer', targetActorId: frame.actorId});
          return;
        }
        if (!seqGate.accept(frame.actorId, frame.seq)) return;
        const next = applyBoardCommand(state, frame.command, 'mod', options.validation);
        if (!next) return;
        state = next;
        options.onState(state);
        post({
          type: 'patch',
          revision: state.revision,
          role: 'mod',
          command: frame.command,
          senderId: frame.actorId,
          seq: frame.seq,
        });
      }
    };
  }

  options.onStatus?.('connected', 'Local browser channel active');
  options.onState(state);
  post({type: 'snapshot', state});

  return {
    send(command: ModBoardCommand): boolean {
      if (disposed) return false;
      const next = applyBoardCommand(state, command, 'host', options.validation);
      if (!next) return false;
      state = next;
      options.onState(state);
      post({
        type: 'patch',
        revision: state.revision,
        role: 'host',
        command,
        senderId: hostActorId,
        seq: ++hostSeq,
      });
      return true;
    },
    rotateCode(): {modCode: string; epoch: number} {
      modCode = generateShareCode();
      state = {...state, epoch: state.epoch + 1, revision: state.revision + 1};
      seqGate.reset();
      options.onState(state);
      post({type: 'revoked', targetRole: 'mod', reason: 'Moderator code rotated by streamer'});
      post({type: 'snapshot', state});
      return {modCode, epoch: state.epoch};
    },
    modCode: () => modCode,
    resync() {
      if (!disposed) post({type: 'snapshot', state});
    },
    state: () => state,
    dispose() {
      if (disposed) return;
      disposed = true;
      seqGate.reset();
      if (channel) {
        channel.onmessage = null;
        channel.close();
      }
    },
  };
}

export interface LocalBoardClientOptions {
  roomId: string;
  role: 'viewer' | 'mod';
  token: string;
  validation?: BoardValidationOptions;
  onState: (state: ModBoardState) => void;
  onStatus?: (status: ModBoardConnectionStatus, detail?: string) => void;
}

/** Local BroadcastChannel client for same-browser OBS preview or moderator tab. */
export function connectLocalModBoard(options: LocalBoardClientOptions): ModBoardClient {
  let state = createEmptyBoardState();
  const actorId = `${options.role}-${randomTokenHex(6)}`;
  const seqGate = createSequenceGate();
  let seq = 0;
  let connected = false;
  let disposed = false;

  if (typeof BroadcastChannel === 'undefined') {
    options.onStatus?.('error', 'BroadcastChannel is unavailable in this browser');
    return {
      send: () => false,
      resync() {},
      state: () => state,
      dispose() { disposed = true; },
    };
  }

  const channel = new BroadcastChannel(localChannelName(options.roomId));
  let joinTimer: ReturnType<typeof setInterval> | null = null;

  const stopJoinTimer = () => {
    if (joinTimer !== null) {
      clearInterval(joinTimer);
      joinTimer = null;
    }
  };

  const sendJoin = () => {
    if (disposed) return;
    channel.postMessage({
      type: 'join',
      role: options.role,
      token: options.token,
      actorId,
    } satisfies LocalWireFrame);
  };

  channel.onmessage = ({data}) => {
    if (disposed || !data || typeof data !== 'object') return;
    const frame = data as Partial<LocalWireFrame>;

    if (frame.type === 'revoked') {
      if (frame.targetActorId && frame.targetActorId !== actorId) return;
      if (frame.targetRole && frame.targetRole !== options.role) return;
      disposed = true;
      stopJoinTimer();
      channel.onmessage = null;
      channel.close();
      options.onStatus?.('revoked', frame.reason || 'Access revoked');
      return;
    }

    if (frame.type === 'snapshot' && frame.state) {
      if (frame.targetActorId && frame.targetActorId !== actorId) return;
      const normalized = normalizeBoardState(frame.state, options.validation);
      if (!normalized) return;
      if (normalized.epoch > state.epoch) seqGate.reset();
      state = normalized;
      if (!connected) {
        connected = true;
        stopJoinTimer();
        options.onStatus?.('connected');
      }
      options.onState(state);
      return;
    }

    if (frame.type === 'patch' && frame.command && (frame.role === 'mod' || frame.role === 'host')) {
      if (!connected) {
        sendJoin();
        return;
      }
      if (typeof frame.revision === 'number' && frame.revision !== state.revision + 1) {
        sendJoin();
        return;
      }
      if (frame.senderId && typeof frame.seq === 'number' && !seqGate.accept(frame.senderId, frame.seq)) {
        return;
      }
      const next = applyBoardCommand(state, frame.command, frame.role, options.validation);
      if (next) {
        state = {...next, revision: frame.revision ?? next.revision};
        options.onState(state);
      } else {
        sendJoin();
      }
    }
  };

  options.onStatus?.('connecting', 'Waiting for local host tab');
  sendJoin();
  joinTimer = setInterval(() => {
    if (!connected && !disposed) sendJoin();
    else stopJoinTimer();
  }, 600);

  return {
    send(command: ModBoardCommand): boolean {
      if (disposed || options.role === 'viewer' || !connected) return false;
      const nextSeq = ++seq;
      channel.postMessage({
        type: 'command',
        role: 'mod',
        token: options.token,
        actorId,
        seq: nextSeq,
        command,
      } satisfies LocalWireFrame);
      return true;
    },
    resync: sendJoin,
    state: () => state,
    dispose() {
      if (disposed) return;
      disposed = true;
      stopJoinTimer();
      seqGate.reset();
      channel.onmessage = null;
      channel.close();
    },
  };
}

export interface RemoteBoardClientOptions {
  /** Base HTTP(S) origin of the deployed relay Worker or local relay server. */
  relayUrl: string;
  roomId: string;
  role: BoardRole;
  token: string;
  validation?: BoardValidationOptions;
  onState: (state: ModBoardState) => void;
  onStatus?: (status: ModBoardConnectionStatus, detail?: string) => void;
  /** Optional WebSocket constructor override for deterministic tests. */
  WebSocketCtor?: typeof WebSocket;
}

export function relayWsEndpoint(relayUrl: string, roomId?: string): string | null {
  const safe = safeRelayBaseUrl(relayUrl);
  if (!safe) return null;
  const u = new URL(safe + '/api/mod-board/ws');
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
  // Only the public room ID is placed in the query so stateless edge routers
  // (e.g. Cloudflare Durable Objects) can route directly to the room isolate.
  // Secrets (hostSecret, viewToken, modCode) are sent strictly in the first WS frame.
  if (roomId) u.searchParams.set('room', roomId);
  return u.href;
}

/** Hardened WebSocket client for Cloudflare Durable Object or Node Mod Board relays. */
export function connectRemoteModBoard(options: RemoteBoardClientOptions): ModBoardClient {
  let state = createEmptyBoardState();
  const wsUrl = relayWsEndpoint(options.relayUrl, options.roomId);
  if (!wsUrl) {
    options.onStatus?.('error', 'Invalid relay URL');
    return {
      send: () => false,
      resync() {},
      state: () => state,
      dispose() {},
    };
  }

  const WS = options.WebSocketCtor ?? WebSocket;
  const actorId = `${options.role}-${randomTokenHex(6)}`;
  const seqGate = createSequenceGate();
  let outboundSeq = 0;
  let socket: WebSocket | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let watchdog: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  let attempts = 0;
  let authed = false;
  let disposed = false;

  const clearWatchdog = () => {
    if (watchdog !== null) {
      clearTimeout(watchdog);
      watchdog = null;
    }
  };

  const clearPing = () => {
    if (pingTimer !== null) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
  };

  const startPing = (current: WebSocket) => {
    clearPing();
    pingTimer = setInterval(() => {
      if (disposed || socket !== current || !authed || current.readyState !== WS.OPEN) {
        clearPing();
        return;
      }
      // Enables Cloudflare Durable Object WebSocket Hibernation auto-response
      // ("ping" -> heartbeat JSON) without waking the DO isolate on idle streams.
      current.send('ping');
    }, RELAY_HEARTBEAT_INTERVAL_MS);
  };

  const armHeartbeatWatchdog = (current: WebSocket) => {
    clearWatchdog();
    watchdog = setTimeout(() => retire(current, true), RELAY_HEARTBEAT_TIMEOUT_MS);
  };

  const schedule = () => {
    if (disposed || retry !== null) return;
    const cap = Math.min(15_000, 500 * 2 ** Math.min(attempts++, 5));
    retry = setTimeout(() => {
      retry = null;
      open();
    }, Math.max(250, Math.floor(Math.random() * cap)));
  };

  const retire = (current: WebSocket, close: boolean) => {
    if (socket !== current) return;
    socket = null;
    authed = false;
    clearWatchdog();
    clearPing();
    current.onopen = current.onmessage = current.onclose = current.onerror = null;
    if (close) {
      try { current.close(); } catch { /* ignore */ }
    }
    if (!disposed) {
      options.onStatus?.('reconnecting');
      schedule();
    }
  };

  const open = () => {
    if (disposed) return;
    options.onStatus?.(attempts ? 'reconnecting' : 'connecting');
    try {
      socket = new WS(wsUrl);
    } catch {
      schedule();
      return;
    }
    const current = socket;
    watchdog = setTimeout(() => retire(current, true), RELAY_HANDSHAKE_TIMEOUT_MS);

    current.onopen = () => {
      if (socket !== current) return;
      clearWatchdog();
      watchdog = setTimeout(() => retire(current, true), RELAY_HANDSHAKE_TIMEOUT_MS);
      // Authenticate in the first frame so room codes/tokens never appear in HTTP access logs.
      current.send(JSON.stringify({
        type: 'auth',
        roomId: options.roomId,
        role: options.role,
        token: options.token,
        actorId,
      }));
    };

    current.onmessage = event => {
      if (socket !== current || typeof event.data !== 'string') return;
      let packet: ModBoardServerPacket;
      try {
        packet = JSON.parse(event.data) as ModBoardServerPacket;
      } catch {
        return;
      }

      if (packet.type === 'heartbeat' && packet.version === RELAY_HEARTBEAT_VERSION) {
        attempts = 0;
        armHeartbeatWatchdog(current);
        return;
      }

      if (packet.type === 'revoked') {
        disposed = true;
        authed = false;
        clearWatchdog();
        clearPing();
        current.onopen = current.onmessage = current.onclose = current.onerror = null;
        try { current.close(); } catch { /* ignore */ }
        socket = null;
        options.onStatus?.('revoked', packet.reason || 'Access revoked');
        return;
      }

      if (packet.type === 'error') {
        options.onStatus?.('error', packet.message);
        return;
      }

      if (packet.type === 'snapshot') {
        attempts = 0;
        authed = true;
        armHeartbeatWatchdog(current);
        startPing(current);
        const normalized = normalizeBoardState(packet.state, options.validation);
        if (normalized) {
          if (normalized.epoch > state.epoch) seqGate.reset();
          state = normalized;
          options.onStatus?.('connected');
          options.onState(state);
        }
        return;
      }

      if (packet.type === 'patch') {
        armHeartbeatWatchdog(current);
        if (packet.revision !== state.revision + 1) {
          current.send(JSON.stringify({type: 'resync'}));
          return;
        }
        if (packet.senderId && typeof packet.seq === 'number' && !seqGate.accept(packet.senderId, packet.seq)) {
          return;
        }
        const effectiveRole = packet.role === 'host' ? 'host' : 'mod';
        const next = applyBoardCommand(state, packet.command, effectiveRole, options.validation);
        if (next) {
          state = {...next, revision: packet.revision};
          options.onState(state);
        } else {
          current.send(JSON.stringify({type: 'resync'}));
        }
      }
    };

    current.onclose = () => retire(current, false);
    current.onerror = () => retire(current, true);
  };

  open();

  return {
    send(command: ModBoardCommand): boolean {
      if (disposed || options.role === 'viewer' || !authed || socket?.readyState !== WS.OPEN) return false;
      socket.send(JSON.stringify({type: 'command', command, seq: ++outboundSeq}));
      return true;
    },
    resync() {
      if (!disposed && authed && socket?.readyState === WS.OPEN) {
        socket.send(JSON.stringify({type: 'resync'}));
      }
    },
    state: () => state,
    dispose() {
      if (disposed) return;
      disposed = true;
      authed = false;
      if (retry !== null) {
        clearTimeout(retry);
        retry = null;
      }
      clearWatchdog();
      clearPing();
      seqGate.reset();
      const old = socket;
      socket = null;
      if (old) {
        old.onopen = old.onmessage = old.onclose = old.onerror = null;
        try { old.close(); } catch { /* ignore */ }
      }
    },
  };
}

export async function createRemoteBoardRoom(
  relayUrl: string,
  options: {format?: BoardFormat; allowExternalImages?: boolean; fetcher?: typeof fetch} = {},
): Promise<RemoteRoomCredentials> {
  const base = safeRelayBaseUrl(relayUrl);
  if (!base) throw new Error('Enter a valid HTTPS relay URL (or local 127.0.0.1 for dev)');
  const fetcher = options.fetcher ?? fetch;
  const res = await fetcher(`${base}/api/mod-board/rooms`, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({
      format: options.format ?? 'landscape',
      allowExternalImages: options.allowExternalImages === true,
    }),
  });
  const data = (await res.json().catch(() => null)) as Partial<RemoteRoomCredentials> & {error?: string} | null;
  if (!res.ok || !data?.roomId || !data.hostSecret || !data.viewToken || !data.modCode) {
    throw new Error(data?.error || `Relay returned HTTP ${res.status}`);
  }
  return {
    roomId: data.roomId,
    hostSecret: data.hostSecret,
    viewToken: data.viewToken,
    modCode: data.modCode,
    epoch: typeof data.epoch === 'number' ? data.epoch : 1,
    allowExternalImages: data.allowExternalImages === true,
  };
}

export async function rotateRemoteBoardCode(
  relayUrl: string,
  roomId: string,
  hostSecret: string,
  options: {allowExternalImages?: boolean; fetcher?: typeof fetch} = {},
): Promise<{modCode: string; epoch: number; allowExternalImages: boolean}> {
  const base = safeRelayBaseUrl(relayUrl);
  if (!base) throw new Error('Invalid relay URL');
  const fetcher = options.fetcher ?? fetch;
  const res = await fetcher(`${base}/api/mod-board/rooms/${encodeURIComponent(roomId)}/rotate`, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({
      hostSecret,
      ...(typeof options.allowExternalImages === 'boolean'
        ? {allowExternalImages: options.allowExternalImages}
        : {}),
    }),
  });
  const data = (await res.json().catch(() => null)) as
    | {modCode?: string; epoch?: number; allowExternalImages?: boolean; error?: string}
    | null;
  if (!res.ok || !data?.modCode) {
    throw new Error(data?.error || `Relay returned HTTP ${res.status}`);
  }
  return {
    modCode: data.modCode,
    epoch: typeof data.epoch === 'number' ? data.epoch : 1,
    allowExternalImages: data.allowExternalImages === true,
  };
}
