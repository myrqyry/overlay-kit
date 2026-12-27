/**
 * Standalone Cloudflare Workers + Durable Object relay for Overlay Kit Mod Board.
 * Keeps Overlay Kit and @myrqyry/chatbus 100% static on GitHub Pages while giving
 * remote moderators ~30 Hz dragging and authoritative, persistent code rotation.
 */
import {
  createModBoardRoomAuthority,
  createModBoardRoomRecord,
  restoreModBoardRoomRecord,
  type ModBoardRoomRecord,
} from '../../../src/mod-board-room';
import type {
  BoardFormat,
  BoardRole,
  ModBoardClientPacket,
  ModBoardServerPacket,
} from '../../../src/mod-board-contract';

interface Env {
  MOD_BOARD_ROOM: DurableObjectNamespace;
  ALLOWED_ORIGINS?: string;
}

interface SocketAttachment {
  role: BoardRole;
  actorId: string;
}

const STORAGE_KEY = 'room-record:v1';
const MAX_CLIENTS_PER_ROOM = 32;
const MAX_CMDS_PER_SEC = 45;
const MAX_BODY_BYTES = 4096;

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin');
  if (!origin) return {};
  const allowList = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  const allowed = allowList.length === 0 || allowList.includes(origin);
  if (!allowed) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

async function readBoundedJson(request: Request): Promise<Record<string, unknown> | null> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return null;
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    // POST /api/mod-board/rooms -> allocate a new Durable Object room
    if (url.pathname === '/api/mod-board/rooms' && request.method === 'POST') {
      const body = await readBoundedJson(request);
      if (!body) return json({ error: 'Invalid request body' }, 400, cors);
      const format: BoardFormat = body.format === 'portrait' ? 'portrait' : 'landscape';
      const allowExternalImages = body.allowExternalImages === true;
      const record = createModBoardRoomRecord({ format, allowExternalImages });
      const stub = env.MOD_BOARD_ROOM.get(env.MOD_BOARD_ROOM.idFromName(record.id));
      const initRes = await stub.fetch('https://internal/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
      });
      if (!initRes.ok) return json({ error: 'Could not create room' }, 500, cors);
      return json(
        {
          roomId: record.id,
          hostSecret: record.hostSecret,
          viewToken: record.viewToken,
          modCode: record.modCode,
          epoch: record.state.epoch,
          allowExternalImages: record.state.allowExternalImages,
        },
        201,
        cors,
      );
    }

    // POST /api/mod-board/rooms/:id/rotate -> rotate share code & kick current mods
    const rotateMatch = /^\/api\/mod-board\/rooms\/([a-f0-9]{12,64})\/rotate$/i.exec(url.pathname);
    if (rotateMatch && request.method === 'POST') {
      const roomId = rotateMatch[1]!.toLowerCase();
      const stub = env.MOD_BOARD_ROOM.get(env.MOD_BOARD_ROOM.idFromName(roomId));
      const body = await request.text();
      if (body.length > MAX_BODY_BYTES) return json({ error: 'Request too large' }, 413, cors);
      const res = await stub.fetch('https://internal/rotate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      return new Response(res.body, {
        status: res.status,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors },
      });
    }

    // WS /api/mod-board/ws -> route to room on first-frame auth via a gateway DO or room query
    // Note: Clients authenticate in the first WebSocket frame with {type:'auth', roomId, role, token}.
    // To route into the room's Durable Object without leaking tokens in URLs, accept on a room-scoped
    // WS upgrade when ?room=<roomId> is absent by inspecting auth in an ephemeral edge bridge OR
    // routing directly when roomId is known. Here we use a lightweight Worker WebSocketPair bridge
    // so tokens NEVER appear in URLs while every room still isolates into its own Durable Object.
    if (url.pathname === '/api/mod-board/ws') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return json({ error: 'WebSocket upgrade required' }, 426, cors);
      }
      const roomHint = url.searchParams.get('room');
      if (roomHint && /^[a-f0-9]{12,64}$/i.test(roomHint)) {
        const stub = env.MOD_BOARD_ROOM.get(env.MOD_BOARD_ROOM.idFromName(roomHint.toLowerCase()));
        return stub.fetch(request);
      }
      // First-frame room routing: wait for auth frame, then forward to the room Durable Object.
      const pair = new WebSocketPair();
      const clientWs = pair[0];
      const edgeWs = pair[1];
      edgeWs.accept();

      let upstream: WebSocket | null = null;
      const authTimeout = setTimeout(() => {
        if (!upstream) {
          try { edgeWs.close(1008, 'Auth timeout'); } catch { /* ignore */ }
        }
      }, 10_000);

      edgeWs.addEventListener('message', async event => {
        if (typeof event.data !== 'string') {
          edgeWs.close(1003, 'Text frames only');
          return;
        }
        if (upstream) {
          if (upstream.readyState === WebSocket.OPEN) upstream.send(event.data);
          return;
        }
        let msg: Partial<ModBoardClientPacket>;
        try {
          msg = JSON.parse(event.data) as Partial<ModBoardClientPacket>;
        } catch {
          edgeWs.close(1007, 'Invalid JSON');
          return;
        }
        if (msg.type !== 'auth' || typeof msg.roomId !== 'string' || !/^[a-f0-9]{12,64}$/i.test(msg.roomId)) {
          edgeWs.close(1008, 'Auth required');
          return;
        }
        clearTimeout(authTimeout);
        const stub = env.MOD_BOARD_ROOM.get(env.MOD_BOARD_ROOM.idFromName(msg.roomId.toLowerCase()));
        const resp = await stub.fetch('https://internal/ws', { headers: { Upgrade: 'websocket' } });
        const doSocket = resp.webSocket;
        if (!doSocket) {
          edgeWs.close(1011, 'Room unavailable');
          return;
        }
        doSocket.accept();
        upstream = doSocket;
        doSocket.addEventListener('message', ev => {
          if (typeof ev.data === 'string' && edgeWs.readyState === WebSocket.OPEN) edgeWs.send(ev.data);
        });
        doSocket.addEventListener('close', ev => {
          try { edgeWs.close(ev.code || 1000, ev.reason); } catch { /* ignore */ }
        });
        doSocket.send(event.data);
      });

      edgeWs.addEventListener('close', () => {
        clearTimeout(authTimeout);
        try { upstream?.close(1000); } catch { /* ignore */ }
      });

      return new Response(null, { status: 101, webSocket: clientWs });
    }

    return json({ error: 'Not found' }, 404, cors);
  },
};

export class ModBoardRoom implements DurableObject {
  private authority: ReturnType<typeof createModBoardRoomAuthority> | null = null;
  private readonly rates = new WeakMap<WebSocket, { windowStart: number; count: number }>();

  constructor(private readonly ctx: DurableObjectState) {
    // WebSocket Hibernation auto-response: keep clients alive without waking the DO.
    this.ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair('ping', JSON.stringify({ type: 'heartbeat', version: 1 })),
    );
  }

  private async ensureAuthority() {
    if (this.authority) return this.authority;
    const saved = await this.ctx.storage.get<ModBoardRoomRecord>(STORAGE_KEY);
    const restored = restoreModBoardRoomRecord(saved);
    if (!restored) return null;
    this.authority = createModBoardRoomAuthority(restored);
    return this.authority;
  }

  private async persist() {
    if (this.authority) {
      await this.ctx.storage.put(STORAGE_KEY, this.authority.record);
    }
  }

  private send(ws: WebSocket, packet: ModBoardServerPacket) {
    try {
      ws.send(JSON.stringify(packet));
    } catch {
      try { ws.close(1011); } catch { /* ignore */ }
    }
  }

  private broadcast(packet: ModBoardServerPacket) {
    const raw = JSON.stringify(packet);
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (!att) continue;
      try { ws.send(raw); } catch { /* ignore */ }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/init' && request.method === 'POST') {
      const existing = await this.ensureAuthority();
      if (existing) return json({ error: 'Room already initialized' }, 409);
      const body = await readBoundedJson(request);
      const restored = restoreModBoardRoomRecord(body);
      if (!restored) return json({ error: 'Invalid room record' }, 400);
      this.authority = createModBoardRoomAuthority(restored);
      await this.persist();
      return json({ ok: true }, 201);
    }

    if (url.pathname === '/rotate' && request.method === 'POST') {
      const auth = await this.ensureAuthority();
      if (!auth) return json({ error: 'Room not found' }, 404);
      const body = await readBoundedJson(request);
      if (!body) return json({ error: 'Invalid request body' }, 400);
      const rotated = auth.rotateCode(body.hostSecret, {
        ...(typeof body.allowExternalImages === 'boolean'
          ? { allowExternalImages: body.allowExternalImages }
          : {}),
      });
      if (!rotated) return json({ error: 'Forbidden' }, 403);
      await this.persist();
      for (const ws of this.ctx.getWebSockets()) {
        const att = ws.deserializeAttachment() as SocketAttachment | null;
        if (!att) continue;
        if (att.role === 'mod') {
          this.send(ws, { type: 'revoked', reason: 'Moderator code rotated by streamer' });
          try { ws.close(1008, 'Code rotated'); } catch { /* ignore */ }
        } else {
          this.send(ws, auth.snapshotPacket(att.role));
        }
      }
      return json({
        modCode: rotated.modCode,
        epoch: rotated.epoch,
        allowExternalImages: rotated.allowExternalImages,
      });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      if (this.ctx.getWebSockets().length >= MAX_CLIENTS_PER_ROOM) {
        return json({ error: 'Room capacity reached' }, 503);
      }
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }

    return json({ error: 'Not found' }, 404);
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (typeof message !== 'string') {
      ws.close(1003, 'Text frames only');
      return;
    }
    if (message === 'ping') {
      this.send(ws, { type: 'heartbeat', version: 1 });
      return;
    }

    const now = Date.now();
    let rate = this.rates.get(ws);
    if (!rate || now - rate.windowStart >= 1000) {
      rate = { windowStart: now, count: 0 };
      this.rates.set(ws, rate);
    }
    if (++rate.count > MAX_CMDS_PER_SEC) {
      ws.close(1008, 'Rate limit exceeded');
      return;
    }

    let packet: ModBoardClientPacket;
    try {
      packet = JSON.parse(message) as ModBoardClientPacket;
    } catch {
      ws.close(1007, 'Invalid JSON');
      return;
    }

    const auth = await this.ensureAuthority();
    if (!auth) {
      this.send(ws, { type: 'revoked', reason: 'Room unavailable' });
      ws.close(1008, 'Room unavailable');
      return;
    }

    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (!att) {
      if (packet.type !== 'auth') {
        ws.close(1008, 'Auth required');
        return;
      }
      const role = auth.authenticate({
        roomId: packet.roomId,
        role: packet.role,
        token: packet.token,
      });
      if (!role) {
        this.send(ws, { type: 'revoked', reason: 'Invalid code or token' });
        ws.close(1008, 'Invalid credentials');
        return;
      }
      const actorId = typeof packet.actorId === 'string' && /^[A-Za-z0-9_-]{1,48}$/.test(packet.actorId)
        ? packet.actorId
        : `${role}-${crypto.randomUUID().slice(0, 8)}`;
      ws.serializeAttachment({ role, actorId } satisfies SocketAttachment);
      this.send(ws, auth.snapshotPacket(role));
      return;
    }

    if (packet.type === 'resync') {
      this.send(ws, auth.snapshotPacket(att.role));
      return;
    }

    if (packet.type === 'command' && (att.role === 'mod' || att.role === 'host')) {
      const patch = auth.applyCommand(att.role, packet.command, {
        senderId: att.actorId,
        seq: packet.seq,
      });
      if (!patch) return;
      await this.persist();
      this.broadcast(patch);
    }
  }
}
