import { createModBoardRenderer } from './mod-board-renderer';
import type { BoardItem, ModBoardCommand, ModBoardState } from './mod-board-contract';

export interface ModBoardEditorHooks {
  role: 'mod' | 'host';
  send: (command: ModBoardCommand) => void;
  onSelect?: (item: BoardItem | null) => void;
  /** Optional drag throttle in ms (default 33ms ≈ 30 Hz). */
  throttleMs?: number;
}

export function createModBoardEditor(root: HTMLElement, hooks: ModBoardEditorHooks) {
  const renderer = createModBoardRenderer(root, { interactive: true });
  const stage = renderer.stage;
  const throttleMs = hooks.throttleMs ?? 33;
  let state: ModBoardState | null = null;
  let selectedId: string | null = null;
  let disposed = false;

  interface DragSession {
    mode: 'move' | 'resize';
    id: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    startW: number;
    stageW: number;
    stageH: number;
    lastSent: number;
    lastX: number;
    lastY: number;
    lastW: number;
    moved: boolean;
  }
  let drag: DragSession | null = null;

  function canEditItem(item: BoardItem): boolean {
    if (!state) return false;
    if (state.frozen && hooks.role !== 'host') return false;
    if (item.locked && hooks.role !== 'host') return false;
    return true;
  }

  function select(id: string | null) {
    const changed = selectedId !== id;
    if (selectedId && changed) renderer.elementFor(selectedId)?.removeAttribute('data-selected');
    selectedId = id;
    const item = state?.items.find(i => i.id === id) ?? null;
    if (id) renderer.elementFor(id)?.setAttribute('data-selected', 'true');
    if (changed) hooks.onSelect?.(item);
  }

  function ensureHandles() {
    if (!state) return;
    for (const item of state.items) {
      const el = renderer.elementFor(item.id);
      if (!el) continue;
      const editable = canEditItem(item);
      el.style.cursor = editable ? 'grab' : 'not-allowed';
      el.style.outline = selectedId === item.id ? '2px solid #89b4fa' : 'none';
      el.style.outlineOffset = '2px';

      let handle = el.querySelector<HTMLElement>(':scope > [data-resize-handle]');
      if (!handle) {
        handle = root.ownerDocument.createElement('span');
        handle.dataset.resizeHandle = 'se';
        handle.setAttribute('aria-label', 'Resize item');
        Object.assign(handle.style, {
          position: 'absolute',
          right: '-7px',
          bottom: '-7px',
          width: '14px',
          height: '14px',
          borderRadius: '50%',
          background: '#cdd6f4',
          border: '2px solid #1e1e2e',
          boxShadow: '0 0 0 1px #89b4fa',
          cursor: 'nwse-resize',
          zIndex: '2',
        });
        el.append(handle);
      }
      handle.hidden = selectedId !== item.id || !editable;
    }
  }

  const onPointerDown = (event: PointerEvent) => {
    if (disposed || !state) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    const itemEl = target?.closest<HTMLElement>('[data-board-item-id]');
    if (!itemEl) {
      select(null);
      ensureHandles();
      return;
    }
    const id = itemEl.dataset.boardItemId!;
    const item = state.items.find(i => i.id === id);
    if (!item) return;

    select(id);
    ensureHandles();
    if (!canEditItem(item)) return;

    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    event.preventDefault();
    try {
      itemEl.setPointerCapture?.(event.pointerId);
    } catch { /* synthetic events without active pointer */ }

    const topZ = Math.max(0, ...state.items.map(i => i.zIndex));
    if (item.zIndex < topZ) {
      hooks.send({ type: 'bring-front', id });
    }

    drag = {
      mode: target?.dataset.resizeHandle ? 'resize' : 'move',
      id,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: item.x,
      startY: item.y,
      startW: item.width,
      stageW: rect.width,
      stageH: rect.height,
      lastSent: 0,
      lastX: item.x,
      lastY: item.y,
      lastW: item.width,
      moved: false,
    };
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const el = renderer.elementFor(drag.id);
    if (!el) return;

    const dxPct = ((event.clientX - drag.startClientX) / drag.stageW) * 100;
    const dyPct = ((event.clientY - drag.startClientY) / drag.stageH) * 100;
    drag.moved = true;

    if (drag.mode === 'move') {
      drag.lastX = Math.max(0, Math.min(100 - drag.startW, drag.startX + dxPct));
      drag.lastY = Math.max(0, Math.min(96, drag.startY + dyPct));
      el.style.left = `${drag.lastX}%`;
      el.style.top = `${drag.lastY}%`;
    } else {
      drag.lastW = Math.max(4, Math.min(100 - drag.startX, Math.min(90, drag.startW + dxPct)));
      el.style.width = `${drag.lastW}%`;
    }

    const now = performance.now();
    if (now - drag.lastSent >= throttleMs) {
      drag.lastSent = now;
      hooks.send({
        type: 'move',
        id: drag.id,
        x: Number(drag.lastX.toFixed(3)),
        y: Number(drag.lastY.toFixed(3)),
        ...(drag.mode === 'resize' ? { width: Number(drag.lastW.toFixed(3)) } : {}),
      });
    }
  };

  const endDrag = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const finished = drag;
    drag = null;
    if (!finished.moved) return;
    hooks.send({
      type: 'move',
      id: finished.id,
      x: Number(finished.lastX.toFixed(3)),
      y: Number(finished.lastY.toFixed(3)),
      ...(finished.mode === 'resize' ? { width: Number(finished.lastW.toFixed(3)) } : {}),
    });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (disposed || !selectedId || !state) return;
    const active = root.ownerDocument.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')) {
      return;
    }
    if (event.key === 'Escape') {
      select(null);
      ensureHandles();
      return;
    }
    const item = state.items.find(i => i.id === selectedId);
    if (!item || !canEditItem(item)) return;

    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      hooks.send({ type: 'remove', id: selectedId });
      select(null);
      ensureHandles();
      return;
    }

    const step = event.shiftKey ? 0.25 : 1;
    let dx = 0;
    let dy = 0;
    if (event.key === 'ArrowLeft') dx = -step;
    else if (event.key === 'ArrowRight') dx = step;
    else if (event.key === 'ArrowUp') dy = -step;
    else if (event.key === 'ArrowDown') dy = step;
    if (dx || dy) {
      event.preventDefault();
      const x = Math.max(0, Math.min(100 - item.width, item.x + dx));
      const y = Math.max(0, Math.min(96, item.y + dy));
      hooks.send({
        type: 'move',
        id: item.id,
        x: Number(x.toFixed(3)),
        y: Number(y.toFixed(3)),
      });
    }
  };

  stage.addEventListener('pointerdown', onPointerDown);
  stage.addEventListener('pointermove', onPointerMove);
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  root.ownerDocument.addEventListener('keydown', onKeyDown);

  return {
    stage,
    applyState(next: ModBoardState) {
      if (disposed) return;
      state = next;
      const projected = drag
        ? {
            ...next,
            items: next.items.map(item =>
              item.id === drag!.id
                ? { ...item, x: drag!.lastX, y: drag!.lastY, width: drag!.lastW }
                : item,
            ),
          }
        : next;
      renderer.render(projected, false);
      if (selectedId) {
        const current = next.items.find(i => i.id === selectedId) ?? null;
        if (!current) select(null);
        else hooks.onSelect?.(current);
      }
      ensureHandles();
    },
    select(id: string | null) {
      select(id);
      ensureHandles();
    },
    getSelectedId() {
      return selectedId;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      drag = null;
      stage.removeEventListener('pointerdown', onPointerDown);
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('pointerup', endDrag);
      stage.removeEventListener('pointercancel', endDrag);
      root.ownerDocument.removeEventListener('keydown', onKeyDown);
      renderer.dispose();
    },
  };
}
