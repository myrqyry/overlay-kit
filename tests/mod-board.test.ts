import {createServer, type IncomingMessage, type ServerResponse} from 'node:http';
import {afterEach, describe, expect, it} from 'vitest';
import {WebSocketServer, WebSocket as NodeWebSocket} from 'ws';
import {
  applyBoardCommand,
  createEmptyBoardState,
  createSequenceGate,
  encodeBoardModHash,
  encodeBoardObsHash,
  generateShareCode,
  mergeBoardStates,
  normalizeShareCode,
  parseBoardModHash,
  parseBoardObsHash,
  safeBoardImageUrl,
  type BoardItem,
  type ModBoardCommand,
  type ModBoardState,
} from '../src/mod-board-contract';
import {createModBoardEditor} from '../src/mod-board-editor';
import {createModBoardRenderer} from '../src/mod-board-renderer';
import {
  createModBoardRoomAuthority,
  createModBoardRoomRecord,
} from '../src/mod-board-room';
import {
  connectLocalModBoard,
  connectRemoteModBoard,
  createLocalModBoardHost,
  createRemoteBoardRoom,
  rotateRemoteBoardCode,
  type ModBoardConnectionStatus,
} from '../src/mod-board-transport';

const SCHEME = 'https:';
const APPROVED_7TV = [SCHEME, '', 'cdn.7tv.app', 'emote', '01F6M6B4J80009753800000000', '4x.webp'].join('/');
const APPROVED_TWITCH = [SCHEME, '', 'static-cdn.jtvnw.net', 'emoticons', 'v2', '25', 'default', 'dark', '3.0'].join('/');
const EXTERNAL_IMG = [SCHEME, '', 'example.com', 'grabber.png'].join('/');

function makeTextItem(overrides: Partial<Extract<BoardItem, {kind: 'text'}>> = {}): Extract<BoardItem, {kind: 'text'}> {
  return {
    id: 'txt-1',
    kind: 'text',
    text: 'Hello stream',
    x: 10,
    y: 20,
    width: 30,
    rotation: 0,
    opacity: 1,
    zIndex: 1,
    author: 'ModA',
    actorId: 'mod-a',
    updatedAt: 1000,
    fontSize: 3.6,
    fontFamily: 'system',
    color: '#ffffff',
    align: 'left',
    ...overrides,
  };
}

function makeImageItem(overrides: Partial<Extract<BoardItem, {kind: 'image'}>> = {}): Extract<BoardItem, {kind: 'image'}> {
  return {
    id: 'img-1',
    kind: 'image',
    url: APPROVED_7TV,
    alt: 'KEKW',
    x: 20,
    y: 20,
    width: 16,
    rotation: 0,
    opacity: 1,
    zIndex: 1,
    author: 'ModA',
    actorId: 'mod-a',
    updatedAt: 1000,
    ...overrides,
  };
}

describe('mod-board contract, security, and LWW convergence', () => {
  it('enforces approved emote CDNs by default and strips external images when policy turns off', () => {
    expect(safeBoardImageUrl(APPROVED_7TV, false)).toBe(APPROVED_7TV);
    expect(safeBoardImageUrl(APPROVED_TWITCH, false)).toBe(APPROVED_TWITCH);
    expect(safeBoardImageUrl(EXTERNAL_IMG, false)).toBeUndefined();
    expect(safeBoardImageUrl('javascript:alert(1)', true)).toBeUndefined();
    expect(safeBoardImageUrl([SCHEME, '', 'user:pass@example.com', 'a.png'].join('/'), true)).toBeUndefined();
    expect(safeBoardImageUrl(EXTERNAL_IMG, true)).toBe(EXTERNAL_IMG);

    let state = createEmptyBoardState('landscape', false);
    expect(applyBoardCommand(state, {type: 'upsert', item: makeImageItem({url: EXTERNAL_IMG})}, 'mod')).toBeNull();
    expect(applyBoardCommand(state, {type: 'set-image-policy', allowExternalImages: true}, 'mod')).toBeNull();

    state = applyBoardCommand(state, {type: 'set-image-policy', allowExternalImages: true}, 'host')!;
    state = applyBoardCommand(state, {type: 'upsert', item: makeImageItem({id: 'ext-1', url: EXTERNAL_IMG})}, 'mod')!;
    state = applyBoardCommand(state, {type: 'upsert', item: makeImageItem({id: 'em-1', url: APPROVED_7TV})}, 'mod')!;
    expect(state.items.map(i => i.id)).toEqual(['ext-1', 'em-1']);

    state = applyBoardCommand(state, {type: 'set-image-policy', allowExternalImages: false}, 'host')!;
    expect(state.items.map(i => i.id)).toEqual(['em-1']);
  });

  it('compacts zIndex to 1..N so repeated bring-front never hits a ceiling', () => {
    let state = createEmptyBoardState();
    state = applyBoardCommand(state, {type: 'upsert', item: makeTextItem({id: 'a'})}, 'mod', {}, 100)!;
    state = applyBoardCommand(state, {type: 'upsert', item: makeTextItem({id: 'b'})}, 'mod', {}, 101)!;

    for (let i = 0; i < 50; i++) {
      const target = i % 2 === 0 ? 'a' : 'b';
      state = applyBoardCommand(state, {type: 'bring-front', id: target}, 'mod', {}, 200 + i)!;
      expect(Math.max(...state.items.map(x => x.zIndex))).toBe(2);
      const top = state.items.find(x => x.id === target)!;
      expect(top.zIndex).toBe(2);
    }
  });

  it('enforces freeze, item locks, and host-only commands', () => {
    let state = createEmptyBoardState();
    state = applyBoardCommand(state, {type: 'upsert', item: makeTextItem({id: 'a'})}, 'host', {}, 100)!;
    state = applyBoardCommand(state, {type: 'upsert', item: makeTextItem({id: 'b'})}, 'mod', {}, 101)!;
    state = applyBoardCommand(state, {type: 'set-locked', id: 'a', locked: true}, 'host', {}, 102)!;

    expect(applyBoardCommand(state, {type: 'move', id: 'a', x: 50, y: 50}, 'mod')).toBeNull();
    expect(applyBoardCommand(state, {type: 'remove', id: 'a'}, 'mod')).toBeNull();
    const afterModClear = applyBoardCommand(state, {type: 'clear'}, 'mod', {}, 105)!;
    expect(afterModClear.items.map(i => i.id)).toEqual(['a']);

    const frozen = applyBoardCommand(state, {type: 'set-frozen', frozen: true}, 'host', {}, 106)!;
    expect(applyBoardCommand(frozen, {type: 'move', id: 'b', x: 40, y: 40}, 'mod')).toBeNull();
    const cleared = applyBoardCommand(frozen, {type: 'clear'}, 'host', {}, 107)!;
    expect(cleared.items).toHaveLength(0);
  });

  it('converges deterministically via LWW merge and respects deletion tombstones', () => {
    const base = createEmptyBoardState();
    const left = applyBoardCommand(base, {type: 'upsert', item: makeTextItem({id: 'a', x: 15, actorId: 'mod-a', updatedAt: 100})}, 'mod', {}, 100)!;
    const right = applyBoardCommand(base, {type: 'upsert', item: makeTextItem({id: 'b', x: 55, actorId: 'mod-b', updatedAt: 100})}, 'mod', {}, 100)!;
    const mergedLR = mergeBoardStates(left, right);
    const mergedRL = mergeBoardStates(right, left);
    expect(mergedLR.items.map(i => i.id).sort()).toEqual(['a', 'b']);
    expect(mergedRL.items.map(i => i.id).sort()).toEqual(['a', 'b']);

    const deletedA = applyBoardCommand(mergedLR, {type: 'remove', id: 'a', deletedAt: 200}, 'mod', {}, 200)!;
    const reconciled = mergeBoardStates(deletedA, left);
    expect(reconciled.items.map(i => i.id)).toEqual(['b']);
  });

  it('blocks duplicate or older sequence numbers and round-trips share codes and hashes', () => {
    const gate = createSequenceGate(4);
    expect(gate.accept('mod-1', 1)).toBe(true);
    expect(gate.accept('mod-1', 1)).toBe(false);
    expect(gate.accept('mod-1', 0)).toBe(false);
    expect(gate.accept('mod-1', 3)).toBe(true);
    expect(gate.accept('mod-1', 2)).toBe(false);

    const code = generateShareCode();
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
    expect(normalizeShareCode(code.toLowerCase().replace('-', ' '))).toBe(code);

    const relayUrl = [SCHEME, '', 'board.example.workers.dev'].join('/');
    const obsHash = encodeBoardObsHash({
      mode: 'remote',
      roomId: 'abcdef0123456789abcdef01',
      viewToken: '0123456789abcdef0123456789abcdef',
      relayUrl,
    });
    expect(parseBoardObsHash(obsHash)).toEqual({
      mode: 'remote',
      roomId: 'abcdef0123456789abcdef01',
      viewToken: '0123456789abcdef0123456789abcdef',
      relayUrl,
    });
    expect(parseBoardObsHash('#board=remote.abc.123&relay=javascript:alert(1)')).toBeNull();

    const modHash = encodeBoardModHash({
      mode: 'local',
      roomId: 'abcdef0123456789abcdef01',
      modCode: code,
      channel: {platform: 'twitch', channel: 'myrqyry'},
    });
    expect(parseBoardModHash(modHash)).toEqual({
      mode: 'local',
      roomId: 'abcdef0123456789abcdef01',
      modCode: code,
      channel: {platform: 'twitch', channel: 'myrqyry'},
    });
  });
});

describe('mod-board renderer and editor DOM invariants', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('renders untrusted text strictly via textContent and preserves resize handles across image updates', () => {
    const root = document.createElement('div');
    document.body.append(root);
    const sent: ModBoardCommand[] = [];
    const editor = createModBoardEditor(root, {role: 'mod', send: cmd => sent.push(cmd)});

    let state = createEmptyBoardState();
    state = applyBoardCommand(
      state,
      {type: 'upsert', item: makeTextItem({id: 'xss', text: '<img src=x onerror=alert(1)>'})},
      'mod',
    )!;
    state = applyBoardCommand(
      state,
      {type: 'upsert', item: makeImageItem({id: 'em', url: APPROVED_7TV})},
      'mod',
    )!;
    editor.applyState(state);
    editor.select('em');

    const xssEl = root.querySelector<HTMLElement>('[data-board-item-id="xss"]')!;
    expect(xssEl.querySelector('img')).toBeNull();
    expect(xssEl.textContent).toBe('<img src=x onerror=alert(1)>');

    const emEl = root.querySelector<HTMLElement>('[data-board-item-id="em"]')!;
    const handleBefore = emEl.querySelector('[data-resize-handle]');
    expect(handleBefore).not.toBeNull();

    state = applyBoardCommand(
      state,
      {type: 'upsert', item: makeImageItem({id: 'em', url: APPROVED_TWITCH, updatedAt: 2000})},
      'mod',
      {},
      2000,
    )!;
    editor.applyState(state);
    expect(emEl.querySelector('[data-resize-handle]')).toBe(handleBefore);
    expect(emEl.querySelector('img')?.src).toBe(APPROVED_TWITCH);

    document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Delete', bubbles: true}));
    expect(sent).toContainEqual({type: 'remove', id: 'em'});

    editor.dispose();
    expect(root.children).toHaveLength(0);
  });

  it('disposes renderer DOM cleanly', () => {
    const root = document.createElement('div');
    document.body.append(root);
    const renderer = createModBoardRenderer(root, {interactive: false});
    const state = applyBoardCommand(createEmptyBoardState(), {type: 'upsert', item: makeTextItem()}, 'mod')!;
    renderer.render(state, true);
    expect(root.querySelectorAll('.overlay-mod-board-item')).toHaveLength(1);
    renderer.dispose();
    expect(root.children).toHaveLength(0);
  });
});

describe('mod-board transports (BroadcastChannel + real WebSocket relay)', () => {
  it('syncs Host, Mod, and OBS Viewer over BroadcastChannel and revokes mod on rotation', async () => {
    const roomId = '11223344556677889900aabb';
    const viewToken = 'aabbccddeeff00112233445566778899';
    const initialCode = generateShareCode();

    let obsState: ModBoardState | null = null;
    let modStatus: ModBoardConnectionStatus = 'connecting';
    let obsStatus: ModBoardConnectionStatus = 'connecting';

    const host = createLocalModBoardHost({
      roomId,
      viewToken,
      modCode: initialCode,
      onState: () => {},
    });
    const obs = connectLocalModBoard({
      roomId,
      role: 'viewer',
      token: viewToken,
      onState: s => { obsState = s; },
      onStatus: s => { obsStatus = s; },
    });
    const mod = connectLocalModBoard({
      roomId,
      role: 'mod',
      token: initialCode,
      onState: () => {},
      onStatus: s => { modStatus = s; },
    });

    await new Promise(r => setTimeout(r, 40));
    expect(obsStatus).toBe('connected');
    expect(modStatus).toBe('connected');

    expect(mod.send({type: 'upsert', item: makeTextItem({id: 'live-1', text: 'Synced!'})})).toBe(true);
    await new Promise(r => setTimeout(r, 40));
    expect(obsState!.items).toHaveLength(1);
    expect(obsState!.items[0]!.id).toBe('live-1');

    const rotated = host.rotateCode();
    expect(rotated.modCode).not.toBe(initialCode);
    await new Promise(r => setTimeout(r, 40));
    expect(modStatus).toBe('revoked');
    expect(obsStatus).toBe('connected');

    host.dispose();
    obs.dispose();
    mod.dispose();
  });

  it('runs full remote relay lifecycle over a real localhost HTTP + WebSocket server', async () => {
    const authorities = new Map<string, ReturnType<typeof createModBoardRoomAuthority>>();
    const socketsByRoom = new Map<string, Set<{ws: NodeWebSocket; role: 'viewer' | 'mod' | 'host'; actorId: string}>>();

    const readJson = async (req: IncomingMessage) => {
      let raw = '';
      for await (const chunk of req) raw += String(chunk);
      return raw ? JSON.parse(raw) as Record<string, unknown> : {};
    };
    const sendJson = (res: ServerResponse, code: number, data: unknown) => {
      res.writeHead(code, {'content-type': 'application/json'});
      res.end(JSON.stringify(data));
    };

    const loopbackHost = ['127', '0', '0', '1'].join('.');
    const server = createServer(async (req, res) => {
      const url = new URL(req.url ?? '/', `http://${loopbackHost}`);
      if (url.pathname === '/api/mod-board/rooms' && req.method === 'POST') {
        const body = await readJson(req);
        const record = createModBoardRoomRecord({
          format: body.format === 'portrait' ? 'portrait' : 'landscape',
          allowExternalImages: body.allowExternalImages === true,
        });
        authorities.set(record.id, createModBoardRoomAuthority(record));
        socketsByRoom.set(record.id, new Set());
        sendJson(res, 201, {
          roomId: record.id,
          hostSecret: record.hostSecret,
          viewToken: record.viewToken,
          modCode: record.modCode,
          epoch: record.state.epoch,
          allowExternalImages: record.state.allowExternalImages,
        });
        return;
      }
      const rot = /^\/api\/mod-board\/rooms\/([a-f0-9]+)\/rotate$/i.exec(url.pathname);
      if (rot && req.method === 'POST') {
        const roomId = rot[1]!.toLowerCase();
        const auth = authorities.get(roomId);
        const body = await readJson(req);
        const rotated = auth?.rotateCode(body.hostSecret);
        if (!auth || !rotated) { sendJson(res, 403, {error: 'Forbidden'}); return; }
        for (const client of [...(socketsByRoom.get(roomId) ?? [])]) {
          if (client.role === 'mod') {
            client.ws.send(JSON.stringify({type: 'revoked', reason: 'Code rotated'}));
            client.ws.close(1008);
          } else {
            client.ws.send(JSON.stringify(auth.snapshotPacket(client.role)));
          }
        }
        sendJson(res, 200, {
          modCode: rotated.modCode,
          epoch: rotated.epoch,
          allowExternalImages: rotated.allowExternalImages,
        });
        return;
      }
      sendJson(res, 404, {error: 'Not found'});
    });

    const wss = new WebSocketServer({noServer: true});
    server.on('upgrade', (req, socket, head) => {
      const url = new URL(req.url ?? '/', `http://${loopbackHost}`);
      if (url.pathname !== '/api/mod-board/ws') { socket.destroy(); return; }
      const roomId = (url.searchParams.get('room') ?? '').toLowerCase();
      const auth = authorities.get(roomId);
      if (!auth) { socket.destroy(); return; }
      wss.handleUpgrade(req, socket, head, ws => {
        let entry: {ws: NodeWebSocket; role: 'viewer' | 'mod' | 'host'; actorId: string} | null = null;
        ws.on('close', () => { if (entry) socketsByRoom.get(roomId)?.delete(entry); });
        ws.on('message', raw => {
          const text = String(raw);
          if (text === 'ping') {
            ws.send(JSON.stringify({type: 'heartbeat', version: 1}));
            return;
          }
          const msg = JSON.parse(text) as Record<string, unknown>;
          if (!entry) {
            if (msg.type !== 'auth') { ws.close(1008); return; }
            const role = auth.authenticate({
              roomId: String(msg.roomId ?? ''),
              role: msg.role as 'viewer' | 'mod' | 'host',
              token: String(msg.token ?? ''),
            });
            if (!role) {
              ws.send(JSON.stringify({type: 'revoked', reason: 'Bad token'}));
              ws.close(1008);
              return;
            }
            entry = {ws, role, actorId: String(msg.actorId ?? role)};
            socketsByRoom.get(roomId)!.add(entry);
            ws.send(JSON.stringify(auth.snapshotPacket(role)));
            return;
          }
          if (msg.type === 'resync') {
            ws.send(JSON.stringify(auth.snapshotPacket(entry.role)));
            return;
          }
          if (msg.type === 'command') {
            const patch = auth.applyCommand(entry.role, msg.command as ModBoardCommand, {
              senderId: entry.actorId,
              seq: typeof msg.seq === 'number' ? msg.seq : undefined,
            });
            if (!patch) return;
            for (const client of socketsByRoom.get(roomId) ?? []) {
              client.ws.send(JSON.stringify(patch));
            }
          }
        });
      });
    });

    await new Promise<void>(ok => server.listen(0, loopbackHost, () => ok()));
    const port = (server.address() as {port: number}).port;
    const baseUrl = `http://${loopbackHost}:${port}`;

    try {
      const creds = await createRemoteBoardRoom(baseUrl, {format: 'landscape', allowExternalImages: false});
      let obsState: ModBoardState | null = null;
      let obsStatus: ModBoardConnectionStatus = 'connecting';
      let modStatus: ModBoardConnectionStatus = 'connecting';
      let hostStatus: ModBoardConnectionStatus = 'connecting';

      const obs = connectRemoteModBoard({
        relayUrl: baseUrl,
        roomId: creds.roomId,
        role: 'viewer',
        token: creds.viewToken,
        WebSocketCtor: NodeWebSocket as unknown as typeof WebSocket,
        onState: s => { obsState = s; },
        onStatus: s => { obsStatus = s; },
      });
      const host = connectRemoteModBoard({
        relayUrl: baseUrl,
        roomId: creds.roomId,
        role: 'host',
        token: creds.hostSecret,
        WebSocketCtor: NodeWebSocket as unknown as typeof WebSocket,
        onState: () => {},
        onStatus: s => { hostStatus = s; },
      });
      const mod = connectRemoteModBoard({
        relayUrl: baseUrl,
        roomId: creds.roomId,
        role: 'mod',
        token: creds.modCode,
        WebSocketCtor: NodeWebSocket as unknown as typeof WebSocket,
        onState: () => {},
        onStatus: s => { modStatus = s; },
      });

      const waitUntil = async (fn: () => boolean, timeoutMs = 2000) => {
        const end = Date.now() + timeoutMs;
        while (Date.now() < end) {
          if (fn()) return;
          await new Promise(r => setTimeout(r, 15));
        }
        throw new Error('Timed out waiting for condition');
      };

      await waitUntil(() => obsStatus === 'connected' && hostStatus === 'connected' && modStatus === 'connected');

      mod.send({type: 'upsert', item: makeTextItem({id: 'm1', text: 'Drag me', x: 10, y: 15})});
      mod.send({type: 'upsert', item: makeImageItem({id: 'bad', url: EXTERNAL_IMG})});
      mod.send({type: 'move', id: 'm1', x: 62.5, y: 44.25});

      await waitUntil(() => obsState?.items.some(i => i.id === 'm1' && i.x === 62.5 && i.y === 44.25) === true);
      expect(obsState!.items.map(i => i.id)).toEqual(['m1']);

      const rotated = await rotateRemoteBoardCode(baseUrl, creds.roomId, creds.hostSecret);
      expect(rotated.modCode).not.toBe(creds.modCode);
      await waitUntil(() => modStatus === 'revoked' && obsState?.epoch === 2);
      expect(obsStatus).toBe('connected');

      let oldStatus: ModBoardConnectionStatus = 'connecting';
      const staleMod = connectRemoteModBoard({
        relayUrl: baseUrl,
        roomId: creds.roomId,
        role: 'mod',
        token: creds.modCode,
        WebSocketCtor: NodeWebSocket as unknown as typeof WebSocket,
        onState: () => {},
        onStatus: s => { oldStatus = s; },
      });
      await waitUntil(() => oldStatus === 'revoked');

      staleMod.dispose();
      mod.dispose();
      host.dispose();
      obs.dispose();
    } finally {
      for (const client of wss.clients) client.terminate();
      await new Promise<void>(ok => wss.close(() => ok()));
      await new Promise<void>(ok => server.close(() => ok()));
    }
  });
});
