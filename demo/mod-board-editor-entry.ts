import './mod-board-editor.css';
import {createBrowserChatSource, parseApprovedEmoteSource} from '@myrqyry/chatbus/browser';
import {allowsEmoteArtwork, type EmoteSafety} from '../src/emote-safety';
import {createLocalBackdrop, fitPreviewScale} from '../src/preview-canvas';
import {
  MAX_BOARD_ITEMS,
  createEmptyBoardState,
  encodeBoardModHash,
  encodeBoardObsHash,
  generateShareCode,
  normalizeShareCode,
  parseBoardModHash,
  randomTokenHex,
  safeBoardImageUrl,
  safeRelayBaseUrl,
  type BoardFont,
  type BoardFormat,
  type BoardItem,
  type ModBoardCommand,
  type ModBoardState,
} from '../src/mod-board-contract';
import {createModBoardEditor} from '../src/mod-board-editor';
import {
  connectLocalModBoard,
  connectRemoteModBoard,
  createLocalModBoardHost,
  createRemoteBoardRoom,
  rotateRemoteBoardCode,
  type ModBoardClient,
  type ModBoardConnectionStatus,
} from '../src/mod-board-transport';

const HOST_STORAGE_KEY = 'overlay-kit-mod-board-host-v1';
const DEFAULT_RELAY = (import.meta.env.VITE_MOD_BOARD_RELAY_URL as string | undefined)?.trim() || '';
const IS_LOOPBACK = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
const VALIDATION = {allowLocalHttp: IS_LOOPBACK};

interface SavedHostSession {
  mode: 'local' | 'remote';
  roomId: string;
  hostSecret: string;
  viewToken: string;
  modCode: string;
  relayUrl?: string;
  format: BoardFormat;
  allowExternalImages: boolean;
}

interface EmoteChoice {
  id: string;
  code: string;
  url: string;
  animated: boolean;
  content?: {sexual?: boolean; edgy?: boolean; epilepsy?: boolean};
}

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const statusPill = el<HTMLElement>('mb-status-pill');
const itemCountEl = el<HTMLElement>('mb-item-count');
const frozenBadge = el<HTMLElement>('mb-frozen-badge');
const tabHost = el<HTMLButtonElement>('tab-host');
const tabMod = el<HTMLButtonElement>('tab-mod');
const panelHost = el<HTMLElement>('panel-host');
const panelMod = el<HTMLElement>('panel-mod');

const hostTransport = el<HTMLSelectElement>('host-transport');
const hostRelayWrap = el<HTMLElement>('host-relay-wrap');
const hostRelayUrl = el<HTMLInputElement>('host-relay-url');
const hostFormat = el<HTMLSelectElement>('host-format');
const hostChannel = el<HTMLInputElement>('host-channel');
const hostStartBtn = el<HTMLButtonElement>('host-start');
const hostStopBtn = el<HTMLButtonElement>('host-stop');
const hostActiveControls = el<HTMLElement>('host-active-controls');
const hostModCodeEl = el<HTMLElement>('host-mod-code');
const copyModCodeBtn = el<HTMLButtonElement>('copy-mod-code');
const rotateModCodeBtn = el<HTMLButtonElement>('rotate-mod-code');
const copyObsUrlBtn = el<HTMLButtonElement>('copy-obs-url');
const openObsUrlLink = el<HTMLAnchorElement>('open-obs-url');
const copyModUrlBtn = el<HTMLButtonElement>('copy-mod-url');
const hostFreeze = el<HTMLInputElement>('host-freeze');
const hostAllowExternal = el<HTMLInputElement>('host-allow-external');
const hostPanicClearBtn = el<HTMLButtonElement>('host-panic-clear');

const modInvitePaste = el<HTMLInputElement>('mod-invite-paste');
const modRoomId = el<HTMLInputElement>('mod-room-id');
const modShareCode = el<HTMLInputElement>('mod-share-code');
const modRelayUrl = el<HTMLInputElement>('mod-relay-url');
const modAuthorName = el<HTMLInputElement>('mod-author-name');
const modJoinBtn = el<HTMLButtonElement>('mod-join');
const modLeaveBtn = el<HTMLButtonElement>('mod-leave');

const canvasViewport = el<HTMLElement>('mb-canvas-viewport');
const canvasFrame = el<HTMLElement>('mb-canvas-frame');
const backdropImg = el<HTMLImageElement>('mb-backdrop-img');
const editorRoot = el<HTMLElement>('mb-editor-root');
const canvasBackdropSelect = el<HTMLSelectElement>('canvas-backdrop');
const canvasLocalFile = el<HTMLInputElement>('canvas-local-file');
const canvasClearFileBtn = el<HTMLButtonElement>('canvas-clear-file');

const addTextInput = el<HTMLTextAreaElement>('add-text-input');
const addTextFont = el<HTMLSelectElement>('add-text-font');
const addTextColor = el<HTMLInputElement>('add-text-color');
const addTextBg = el<HTMLInputElement>('add-text-bg');
const addTextBgEnable = el<HTMLInputElement>('add-text-bg-enable');
const addTextBtn = el<HTMLButtonElement>('btn-add-text');

const emotePlatform = el<HTMLSelectElement>('emote-platform');
const emoteChannel = el<HTMLInputElement>('emote-channel');
const loadEmotesBtn = el<HTMLButtonElement>('btn-load-emotes');
const emoteSearch = el<HTMLInputElement>('emote-search');
const emoteSafety = el<HTMLSelectElement>('emote-safety');
const emoteStatus = el<HTMLElement>('emote-status');
const emoteGrid = el<HTMLElement>('emote-grid');

const externalPolicyNote = el<HTMLElement>('external-policy-note');
const addImageUrl = el<HTMLInputElement>('add-image-url');
const addImageBtn = el<HTMLButtonElement>('btn-add-image');

const selectedPanel = el<HTMLElement>('selected-panel');
const selectedMeta = el<HTMLElement>('selected-meta');
const selectedTextFields = el<HTMLElement>('selected-text-fields');
const editTextInput = el<HTMLTextAreaElement>('edit-text-input');
const editFontSize = el<HTMLInputElement>('edit-font-size');
const editTextColor = el<HTMLInputElement>('edit-text-color');
const editRotation = el<HTMLInputElement>('edit-rotation');
const editOpacity = el<HTMLInputElement>('edit-opacity');
const bringFrontBtn = el<HTMLButtonElement>('btn-bring-front');
const lockItemBtn = el<HTMLButtonElement>('btn-lock-item');
const deleteItemBtn = el<HTMLButtonElement>('btn-delete-item');

const localActorId = 'ed-' + randomTokenHex(6);
let activeMode: 'host' | 'mod' = 'host';
let activeSession: SavedHostSession | null = null;
let localHost: ReturnType<typeof createLocalModBoardHost> | null = null;
let client: ModBoardClient | null = null;
let editor: ReturnType<typeof createModBoardEditor> | null = null;
let currentState: ModBoardState = createEmptyBoardState();
let selectedItem: BoardItem | null = null;
let loadedEmotes: EmoteChoice[] = [];

const backdrop = createLocalBackdrop({
  onChange(url) {
    if (url) {
      backdropImg.src = url;
      backdropImg.hidden = false;
      canvasClearFileBtn.hidden = false;
    } else {
      backdropImg.removeAttribute('src');
      backdropImg.hidden = true;
      canvasClearFileBtn.hidden = true;
    }
  },
});

function setStatus(state: ModBoardConnectionStatus | 'idle', text?: string) {
  statusPill.dataset.state = state;
  statusPill.textContent = text ?? state;
}

function updateCanvasScale() {
  const baseW = currentState.format === 'portrait' ? 720 : 1280;
  const baseH = currentState.format === 'portrait' ? 1280 : 720;
  const rect = canvasViewport.getBoundingClientRect();
  const scale = fitPreviewScale(Math.max(100, rect.width - 8), Math.max(100, rect.height - 8), baseW, baseH);
  canvasFrame.style.width = `${baseW}px`;
  canvasFrame.style.height = `${baseH}px`;
  canvasFrame.style.transform = `scale(${scale || 0.5})`;
}

const resizeObserver = typeof ResizeObserver !== 'undefined'
  ? new ResizeObserver(updateCanvasScale)
  : null;
resizeObserver?.observe(canvasViewport);
window.addEventListener('resize', updateCanvasScale);

function parseChannelInput(raw: string): {platform: 'twitch' | 'kick'; channel: string} | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const idx = trimmed.indexOf(':');
  const platform = idx > 0 ? trimmed.slice(0, idx).toLowerCase() : 'twitch';
  const channel = (idx > 0 ? trimmed.slice(idx + 1) : trimmed).trim();
  if ((platform === 'twitch' || platform === 'kick') && /^[A-Za-z0-9_-]{1,64}$/.test(channel)) {
    return {platform, channel};
  }
  return undefined;
}

function buildObsUrl(session: SavedHostSession): string {
  const url = new URL('./mod-board.html', location.href);
  url.hash = encodeBoardObsHash({
    mode: session.mode,
    roomId: session.roomId,
    viewToken: session.viewToken,
    ...(session.mode === 'remote' && session.relayUrl ? {relayUrl: session.relayUrl} : {}),
  });
  return url.href;
}

function buildModUrl(session: SavedHostSession): string {
  const url = new URL('./mod-board-editor.html', location.href);
  const channel = parseChannelInput(hostChannel.value);
  url.hash = encodeBoardModHash({
    mode: session.mode,
    roomId: session.roomId,
    modCode: session.modCode,
    ...(session.mode === 'remote' && session.relayUrl ? {relayUrl: session.relayUrl} : {}),
    ...(channel ? {channel} : {}),
  });
  return url.href;
}

function saveHostSession(session: SavedHostSession | null) {
  try {
    if (session) localStorage.setItem(HOST_STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(HOST_STORAGE_KEY);
  } catch { /* storage blocked */ }
}

function loadHostSession(): SavedHostSession | null {
  try {
    const raw = localStorage.getItem(HOST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedHostSession>;
    if (
      (parsed.mode !== 'local' && parsed.mode !== 'remote') ||
      typeof parsed.roomId !== 'string' ||
      typeof parsed.hostSecret !== 'string' ||
      typeof parsed.viewToken !== 'string' ||
      typeof parsed.modCode !== 'string'
    ) {
      return null;
    }
    return {
      mode: parsed.mode,
      roomId: parsed.roomId,
      hostSecret: parsed.hostSecret,
      viewToken: parsed.viewToken,
      modCode: parsed.modCode,
      ...(typeof parsed.relayUrl === 'string' ? {relayUrl: parsed.relayUrl} : {}),
      format: parsed.format === 'portrait' ? 'portrait' : 'landscape',
      allowExternalImages: parsed.allowExternalImages === true,
    };
  } catch {
    return null;
  }
}

function sendCommand(command: ModBoardCommand): boolean {
  if (localHost) return localHost.send(command);
  if (client) return client.send(command);
  return false;
}

function refreshHostShareControls() {
  if (!activeSession) {
    hostActiveControls.hidden = true;
    hostStopBtn.hidden = true;
    hostStartBtn.textContent = 'Start Board';
    return;
  }
  hostActiveControls.hidden = false;
  hostStopBtn.hidden = false;
  hostStartBtn.textContent = 'New Room';
  hostModCodeEl.textContent = activeSession.modCode;
  openObsUrlLink.href = buildObsUrl(activeSession);
}

function syncSelectedPanel(item: BoardItem | null) {
  selectedItem = item;
  if (!item) {
    selectedPanel.hidden = true;
    return;
  }
  selectedPanel.hidden = false;
  selectedMeta.textContent = `${item.kind === 'text' ? 'Text' : 'Image'} • by ${item.author}${item.locked ? ' • Locked' : ''}`;
  editRotation.value = String(Math.round(item.rotation));
  editOpacity.value = String(item.opacity);
  if (item.kind === 'text') {
    selectedTextFields.hidden = false;
    if (document.activeElement !== editTextInput) editTextInput.value = item.text;
    editFontSize.value = String(item.fontSize);
    editTextColor.value = item.color.length === 7 ? item.color : '#ffffff';
  } else {
    selectedTextFields.hidden = true;
  }
  lockItemBtn.hidden = activeMode !== 'host';
  lockItemBtn.textContent = item.locked ? 'Unlock' : 'Lock';
}

function handleBoardState(next: ModBoardState) {
  const formatChanged = next.format !== currentState.format;
  currentState = next;
  itemCountEl.textContent = `${next.items.length} / ${MAX_BOARD_ITEMS} items`;
  frozenBadge.hidden = !next.frozen;
  hostFreeze.checked = next.frozen;
  hostAllowExternal.checked = next.allowExternalImages;
  hostFormat.value = next.format;
  externalPolicyNote.textContent = next.allowExternalImages
    ? 'External HTTPS image URLs enabled by streamer.'
    : 'Approved emote CDN URLs only (streamer has external URLs off).';

  if (formatChanged) updateCanvasScale();
  editor?.applyState(next);
}

function mountEditor(role: 'host' | 'mod') {
  editor?.dispose();
  editor = createModBoardEditor(editorRoot, {
    role,
    send: sendCommand,
    onSelect: syncSelectedPanel,
  });
  editor.applyState(currentState);
  updateCanvasScale();
}

function disconnectActive() {
  localHost?.dispose();
  localHost = null;
  client?.dispose();
  client = null;
  editor?.dispose();
  editor = null;
  currentState = createEmptyBoardState();
  syncSelectedPanel(null);
  itemCountEl.textContent = `0 / ${MAX_BOARD_ITEMS} items`;
  frozenBadge.hidden = true;
  modLeaveBtn.hidden = true;
  setStatus('idle', 'Not connected');
}

function switchTab(mode: 'host' | 'mod') {
  activeMode = mode;
  tabHost.setAttribute('aria-selected', String(mode === 'host'));
  tabMod.setAttribute('aria-selected', String(mode === 'mod'));
  panelHost.hidden = mode !== 'host';
  panelMod.hidden = mode !== 'mod';
  lockItemBtn.hidden = mode !== 'host';
}

async function copyText(button: HTMLButtonElement, text: string) {
  const original = button.textContent ?? '';
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied!';
  } catch {
    button.textContent = 'Copy failed';
  }
  setTimeout(() => { button.textContent = original; }, 1200);
}

function connectHostSession(session: SavedHostSession) {
  disconnectActive();
  activeSession = session;
  saveHostSession(session);
  refreshHostShareControls();
  mountEditor('host');

  if (session.mode === 'local') {
    localHost = createLocalModBoardHost({
      roomId: session.roomId,
      viewToken: session.viewToken,
      modCode: session.modCode,
      initialState: createEmptyBoardState(session.format, session.allowExternalImages, 1),
      validation: VALIDATION,
      onState: handleBoardState,
      onStatus: (s, detail) => setStatus(s, detail || `Local host (${s})`),
    });
  } else {
    client = connectRemoteModBoard({
      relayUrl: session.relayUrl!,
      roomId: session.roomId,
      role: 'host',
      token: session.hostSecret,
      validation: VALIDATION,
      onState: handleBoardState,
      onStatus: (s, detail) => setStatus(s, detail ? `${s}: ${detail}` : `Host ${s}`),
    });
  }
}

async function startNewHostBoard() {
  const mode = hostTransport.value === 'remote' ? 'remote' : 'local';
  const format: BoardFormat = hostFormat.value === 'portrait' ? 'portrait' : 'landscape';
  const allowExternalImages = hostAllowExternal.checked;

  if (mode === 'local') {
    const session: SavedHostSession = {
      mode: 'local',
      roomId: randomTokenHex(12),
      hostSecret: randomTokenHex(24),
      viewToken: randomTokenHex(24),
      modCode: generateShareCode(),
      format,
      allowExternalImages,
    };
    connectHostSession(session);
    return;
  }

  const relayUrl = safeRelayBaseUrl(hostRelayUrl.value);
  if (!relayUrl) {
    setStatus('error', 'Enter a valid HTTPS relay URL');
    return;
  }
  setStatus('connecting', 'Creating room...');
  hostStartBtn.disabled = true;
  try {
    const creds = await createRemoteBoardRoom(relayUrl, {format, allowExternalImages});
    const session: SavedHostSession = {
      mode: 'remote',
      roomId: creds.roomId,
      hostSecret: creds.hostSecret,
      viewToken: creds.viewToken,
      modCode: creds.modCode,
      relayUrl,
      format,
      allowExternalImages: creds.allowExternalImages,
    };
    connectHostSession(session);
  } catch (err) {
    setStatus('error', err instanceof Error ? err.message : 'Could not create room');
  } finally {
    hostStartBtn.disabled = false;
  }
}

function joinAsMod() {
  const roomId = modRoomId.value.trim().toLowerCase();
  const code = normalizeShareCode(modShareCode.value);
  if (!/^[a-f0-9]{12,64}$/.test(roomId)) {
    setStatus('error', 'Invalid Room ID');
    return;
  }
  if (!code) {
    setStatus('error', 'Enter an 8-character Share Code');
    return;
  }
  modShareCode.value = code;
  const rawRelay = modRelayUrl.value.trim();
  let relayUrl: string | null = null;
  if (rawRelay) {
    relayUrl = safeRelayBaseUrl(rawRelay);
    if (!relayUrl) {
      setStatus('error', 'Invalid Relay URL');
      return;
    }
  }

  disconnectActive();
  switchTab('mod');
  mountEditor('mod');
  modLeaveBtn.hidden = false;

  if (relayUrl) {
    client = connectRemoteModBoard({
      relayUrl,
      roomId,
      role: 'mod',
      token: code,
      validation: VALIDATION,
      onState: handleBoardState,
      onStatus: (s, detail) => setStatus(s, detail ? `${s}: ${detail}` : `Mod ${s}`),
    });
  } else {
    client = connectLocalModBoard({
      roomId,
      role: 'mod',
      token: code,
      validation: VALIDATION,
      onState: handleBoardState,
      onStatus: (s, detail) => setStatus(s, detail ? `${s}: ${detail}` : `Local mod ${s}`),
    });
  }
}

function currentAuthor(): string {
  if (activeMode === 'host') return 'Streamer';
  return modAuthorName.value.trim().slice(0, 32) || 'Mod';
}

function placeText() {
  const text = addTextInput.value.trim();
  if (!text) return;
  const fontFamily = (['system', 'rounded', 'mono', 'serif'].includes(addTextFont.value)
    ? addTextFont.value
    : 'system') as BoardFont;
  const id = 'txt-' + randomTokenHex(6);
  const ok = sendCommand({
    type: 'upsert',
    item: {
      id,
      kind: 'text',
      text,
      x: 34,
      y: 42,
      width: 32,
      rotation: 0,
      opacity: 1,
      zIndex: currentState.items.length + 1,
      author: currentAuthor(),
      actorId: localActorId,
      updatedAt: Date.now(),
      fontSize: 3.8,
      fontFamily,
      color: addTextColor.value || '#ffffff',
      ...(addTextBgEnable.checked ? {background: addTextBg.value || '#1e1e2e'} : {}),
      align: 'center',
    },
  });
  if (ok) {
    addTextInput.value = '';
    editor?.select(id);
  }
}

function placeImage(url: string, alt: string) {
  const safe = safeBoardImageUrl(url, currentState.allowExternalImages, VALIDATION);
  if (!safe) {
    setStatus('error', currentState.allowExternalImages
      ? 'Image URL must be valid HTTPS'
      : 'Blocked: external image URLs are disabled by streamer');
    return;
  }
  const id = 'img-' + randomTokenHex(6);
  const ok = sendCommand({
    type: 'upsert',
    item: {
      id,
      kind: 'image',
      url: safe,
      alt: alt.trim() || 'Board image',
      x: 42,
      y: 36,
      width: 14,
      rotation: 0,
      opacity: 1,
      zIndex: currentState.items.length + 1,
      author: currentAuthor(),
      actorId: localActorId,
      updatedAt: Date.now(),
    },
  });
  if (ok) editor?.select(id);
}

function renderEmoteGrid() {
  const query = emoteSearch.value.trim().toLowerCase();
  const safety = (emoteSafety.value || 'flagged') as EmoteSafety;
  const matches = loadedEmotes.filter(e => {
    if (query && !e.code.toLowerCase().includes(query)) return false;
    return allowsEmoteArtwork(
      {
        id: e.id,
        code: e.code,
        url: e.url,
        animated: e.animated,
        content: e.content,
        overlays: [],
        modifiers: [],
      },
      safety,
    );
  });

  emoteGrid.replaceChildren();
  for (const emote of matches.slice(0, 120)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mb-emote-btn';
    btn.title = emote.code;
    btn.setAttribute('aria-label', `Place emote ${emote.code}`);
    const img = document.createElement('img');
    img.src = emote.url;
    img.alt = emote.code;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    btn.append(img);
    btn.addEventListener('click', () => placeImage(emote.url, emote.code));
    emoteGrid.append(btn);
  }
  if (loadedEmotes.length) {
    emoteStatus.textContent = `Showing ${Math.min(matches.length, 120)} of ${matches.length} safe emotes.`;
  }
}

async function loadChannelEmotes(platform: 'twitch' | 'kick', channel: string) {
  const clean = channel.trim();
  if (!clean) return;
  emoteStatus.textContent = `Loading ${platform}:${clean} emotes...`;
  loadEmotesBtn.disabled = true;
  try {
    const source = createBrowserChatSource();
    const {emotes} = await source.emotes(clean, platform);
    loadedEmotes = Object.values(emotes)
      .filter(emote => parseApprovedEmoteSource(emote.url) !== null)
      .map(emote => ({
        id: emote.id,
        code: emote.code,
        url: emote.url,
        animated: emote.animated === true,
        content: emote.content,
      }))
      .sort((a, b) => a.code.localeCompare(b.code));
    renderEmoteGrid();
    if (!loadedEmotes.length) emoteStatus.textContent = `No approved emotes found for ${platform}:${clean}.`;
  } catch (err) {
    emoteStatus.textContent = err instanceof Error ? err.message : 'Failed to load emotes';
  } finally {
    loadEmotesBtn.disabled = false;
  }
}

function applyInviteText(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  let hash = trimmed;
  try {
    if (trimmed.includes('://')) hash = new URL(trimmed).hash;
  } catch { /* treat as raw hash */ }
  const parsed = parseBoardModHash(hash);
  if (!parsed) return false;
  modRoomId.value = parsed.roomId;
  modShareCode.value = parsed.modCode;
  modRelayUrl.value = parsed.mode === 'remote' ? (parsed.relayUrl ?? '') : '';
  if (parsed.channel) {
    emotePlatform.value = parsed.channel.platform;
    emoteChannel.value = parsed.channel.channel;
    void loadChannelEmotes(parsed.channel.platform, parsed.channel.channel);
  }
  return true;
}

// Event wiring
tabHost.addEventListener('click', () => switchTab('host'));
tabMod.addEventListener('click', () => switchTab('mod'));

hostTransport.addEventListener('change', () => {
  hostRelayWrap.hidden = hostTransport.value !== 'remote';
});
hostStartBtn.addEventListener('click', () => { void startNewHostBoard(); });
hostStopBtn.addEventListener('click', () => {
  activeSession = null;
  saveHostSession(null);
  refreshHostShareControls();
  disconnectActive();
});

copyModCodeBtn.addEventListener('click', () => {
  if (activeSession) void copyText(copyModCodeBtn, activeSession.modCode);
});
copyObsUrlBtn.addEventListener('click', () => {
  if (activeSession) void copyText(copyObsUrlBtn, buildObsUrl(activeSession));
});
copyModUrlBtn.addEventListener('click', () => {
  if (activeSession) void copyText(copyModUrlBtn, buildModUrl(activeSession));
});
hostChannel.addEventListener('input', () => {
  if (activeSession) refreshHostShareControls();
});

rotateModCodeBtn.addEventListener('click', async () => {
  if (!activeSession) return;
  if (activeSession.mode === 'local' && localHost) {
    const rotated = localHost.rotateCode();
    activeSession = {...activeSession, modCode: rotated.modCode};
    saveHostSession(activeSession);
    refreshHostShareControls();
    return;
  }
  if (activeSession.mode === 'remote' && activeSession.relayUrl) {
    rotateModCodeBtn.disabled = true;
    try {
      const rotated = await rotateRemoteBoardCode(
        activeSession.relayUrl,
        activeSession.roomId,
        activeSession.hostSecret,
      );
      activeSession = {...activeSession, modCode: rotated.modCode};
      saveHostSession(activeSession);
      refreshHostShareControls();
    } catch (err) {
      setStatus('error', err instanceof Error ? err.message : 'Rotate failed');
    } finally {
      rotateModCodeBtn.disabled = false;
    }
  }
});

hostFreeze.addEventListener('change', () => {
  sendCommand({type: 'set-frozen', frozen: hostFreeze.checked});
});
hostAllowExternal.addEventListener('change', () => {
  if (activeSession) {
    activeSession = {...activeSession, allowExternalImages: hostAllowExternal.checked};
    saveHostSession(activeSession);
  }
  sendCommand({type: 'set-image-policy', allowExternalImages: hostAllowExternal.checked});
});
hostFormat.addEventListener('change', () => {
  const format: BoardFormat = hostFormat.value === 'portrait' ? 'portrait' : 'landscape';
  if (activeSession) {
    activeSession = {...activeSession, format};
    saveHostSession(activeSession);
  }
  sendCommand({type: 'set-format', format});
});
hostPanicClearBtn.addEventListener('click', () => {
  sendCommand({type: 'clear'});
});

modInvitePaste.addEventListener('input', () => {
  applyInviteText(modInvitePaste.value);
});
modJoinBtn.addEventListener('click', joinAsMod);
modLeaveBtn.addEventListener('click', disconnectActive);

canvasBackdropSelect.addEventListener('change', () => {
  canvasFrame.dataset.backdrop = canvasBackdropSelect.value;
});
canvasLocalFile.addEventListener('change', () => {
  const file = canvasLocalFile.files?.[0];
  if (file) void backdrop.select(file);
});
canvasClearFileBtn.addEventListener('click', () => {
  canvasLocalFile.value = '';
  backdrop.clear();
});

addTextBtn.addEventListener('click', placeText);
addTextInput.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    placeText();
  }
});

addImageBtn.addEventListener('click', () => {
  const url = addImageUrl.value.trim();
  if (!url) return;
  placeImage(url, 'Board image');
  addImageUrl.value = '';
});

loadEmotesBtn.addEventListener('click', () => {
  const platform = emotePlatform.value === 'kick' ? 'kick' : 'twitch';
  void loadChannelEmotes(platform, emoteChannel.value);
});
emoteSearch.addEventListener('input', renderEmoteGrid);
emoteSafety.addEventListener('change', renderEmoteGrid);

editTextInput.addEventListener('input', () => {
  if (!selectedItem || selectedItem.kind !== 'text') return;
  const text = editTextInput.value.trim();
  if (!text) return;
  sendCommand({
    type: 'upsert',
    item: {...selectedItem, text, actorId: localActorId, updatedAt: Date.now()},
  });
});
editFontSize.addEventListener('input', () => {
  if (!selectedItem || selectedItem.kind !== 'text') return;
  sendCommand({
    type: 'upsert',
    item: {...selectedItem, fontSize: Number(editFontSize.value), actorId: localActorId, updatedAt: Date.now()},
  });
});
editTextColor.addEventListener('input', () => {
  if (!selectedItem || selectedItem.kind !== 'text') return;
  sendCommand({
    type: 'upsert',
    item: {...selectedItem, color: editTextColor.value, actorId: localActorId, updatedAt: Date.now()},
  });
});
editRotation.addEventListener('input', () => {
  if (!selectedItem) return;
  sendCommand({
    type: 'move',
    id: selectedItem.id,
    x: selectedItem.x,
    y: selectedItem.y,
    rotation: Number(editRotation.value),
  });
});
editOpacity.addEventListener('input', () => {
  if (!selectedItem) return;
  sendCommand({
    type: 'upsert',
    item: {...selectedItem, opacity: Number(editOpacity.value), actorId: localActorId, updatedAt: Date.now()},
  });
});
bringFrontBtn.addEventListener('click', () => {
  if (selectedItem) sendCommand({type: 'bring-front', id: selectedItem.id});
});
lockItemBtn.addEventListener('click', () => {
  if (selectedItem && activeMode === 'host') {
    sendCommand({type: 'set-locked', id: selectedItem.id, locked: !selectedItem.locked});
  }
});
deleteItemBtn.addEventListener('click', () => {
  if (selectedItem) {
    sendCommand({type: 'remove', id: selectedItem.id});
    editor?.select(null);
  }
});

// Boot initialization
if (DEFAULT_RELAY) {
  hostRelayUrl.value = DEFAULT_RELAY;
  modRelayUrl.value = DEFAULT_RELAY;
  hostTransport.value = 'remote';
  hostRelayWrap.hidden = false;
}

if (location.hash && applyInviteText(location.hash)) {
  switchTab('mod');
  joinAsMod();
} else {
  const saved = loadHostSession();
  if (saved) {
    hostTransport.value = saved.mode;
    hostRelayWrap.hidden = saved.mode !== 'remote';
    if (saved.relayUrl) hostRelayUrl.value = saved.relayUrl;
    hostFormat.value = saved.format;
    hostAllowExternal.checked = saved.allowExternalImages;
    connectHostSession(saved);
  } else {
    updateCanvasScale();
  }
}

window.addEventListener('pagehide', () => {
  disconnectActive();
  backdrop.dispose();
  resizeObserver?.disconnect();
}, {once: true});
