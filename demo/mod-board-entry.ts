import {broadcastInsets} from '../src/broadcast-safe';
import {parseBoardObsHash} from '../src/mod-board-contract';
import {createModBoardRenderer} from '../src/mod-board-renderer';
import {
  connectLocalModBoard,
  connectRemoteModBoard,
  type ModBoardClient,
} from '../src/mod-board-transport';

const root = document.getElementById('mod-board-root')!;
let client: ModBoardClient | null = null;
let renderer: ReturnType<typeof createModBoardRenderer> | null = null;

function readInsets() {
  const params = new URLSearchParams(location.search);
  const preset = params.get('broadcastSafe');
  const rawClearance = params.get('bottomClearance');
  const clearance = rawClearance !== null ? Number(rawClearance) : 0;
  return broadcastInsets(preset, clearance);
}

function unmount() {
  client?.dispose();
  client = null;
  renderer?.dispose();
  renderer = null;
  root.replaceChildren();
  delete root.dataset.boardStatus;
  delete root.dataset.boardMode;
}

function mount() {
  unmount();
  // Fail closed on missing or invalid URL fragments; never open a default room.
  const target = parseBoardObsHash(location.hash);
  if (!target) {
    root.dataset.boardStatus = 'invalid';
    return;
  }

  root.dataset.boardMode = target.mode;
  root.dataset.boardStatus = 'connecting';
  renderer = createModBoardRenderer(root, {
    interactive: false,
    broadcastInsets: readInsets(),
  });

  const isLoopback = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  const validation = {allowLocalHttp: isLoopback};
  const onState = (state: Parameters<NonNullable<typeof renderer>['render']>[0]) => {
    renderer?.render(state, true);
  };
  const onStatus = (status: string) => {
    root.dataset.boardStatus = status;
  };

  if (target.mode === 'local') {
    client = connectLocalModBoard({
      roomId: target.roomId,
      role: 'viewer',
      token: target.viewToken,
      validation,
      onState,
      onStatus,
    });
  } else {
    client = connectRemoteModBoard({
      relayUrl: target.relayUrl!,
      roomId: target.roomId,
      role: 'viewer',
      token: target.viewToken,
      validation,
      onState,
      onStatus,
    });
  }
}

window.addEventListener('hashchange', mount);
window.addEventListener('pagehide', unmount, {once: true});
mount();
