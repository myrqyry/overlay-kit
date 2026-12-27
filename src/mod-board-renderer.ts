import { getEmotePixelProxyUrl } from '@myrqyry/chatbus/browser';
import { applyBroadcastInsets, type BroadcastInsets } from './broadcast-safe';
import { observeSurfaceVisibility } from './obs-visibility';
import { prefersReducedMotion, subscribeReducedMotion } from './reduced-motion';
import {
  MOD_BOARD_FONT_STACKS,
  type BoardItem,
  type ModBoardState,
} from './mod-board-contract';

export interface ModBoardRendererOptions {
  /** Interactive mode enables pointer events for the moderator editor. */
  interactive?: boolean;
  /** Optional broadcast-safe margin insets for OBS source rendering. */
  broadcastInsets?: BroadcastInsets;
}

interface RenderedNode {
  el: HTMLElement;
  content: HTMLElement;
  kind: BoardItem['kind'];
  url?: string;
}

/**
 * Transparent, self-contained OBS board layer.
 * Zero innerHTML; separate content wrapper preserves editor handles across updates.
 */
export function createModBoardRenderer(root: HTMLElement, options: ModBoardRendererOptions = {}) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;

  const wrapper = doc.createElement('div');
  wrapper.className = 'overlay-mod-board-frame';
  Object.assign(wrapper.style, {
    position: 'relative',
    width: '100%',
    height: '100%',
    boxSizing: 'border-box',
    overflow: 'hidden',
  });

  const stage = doc.createElement('div');
  stage.className = 'overlay-mod-board';
  Object.assign(stage.style, {
    position: 'relative',
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    containerType: 'size',
    pointerEvents: options.interactive ? 'auto' : 'none',
    userSelect: 'none',
  });

  if (options.broadcastInsets) {
    applyBroadcastInsets(wrapper, options.broadcastInsets);
    const { top, right, bottom, left } = options.broadcastInsets;
    if (top || right || bottom || left) {
      wrapper.style.padding = `${top}% ${right}% ${bottom}% ${left}%`;
    }
  }

  wrapper.append(stage);
  root.append(wrapper);

  const nodes = new Map<string, RenderedNode>();
  let reducedMotion = prefersReducedMotion(win);
  let lastState: ModBoardState | null = null;
  let lastSmooth = true;
  let disposed = false;

  const unsubMotion = subscribeReducedMotion(win, () => {
    reducedMotion = prefersReducedMotion(win);
    if (lastState && !disposed) renderState(lastState, lastSmooth);
  });

  const visibility = options.interactive
    ? null
    : observeSurfaceVisibility(doc, () => {
        if (disposed) return;
        const visible = visibility!.visible();
        stage.dataset.surfaceVisible = String(visible);
        if (visible && lastState) renderState(lastState, false);
      });

  function applyBox(el: HTMLElement, item: BoardItem, smooth: boolean) {
    el.style.left = `${item.x}%`;
    el.style.top = `${item.y}%`;
    el.style.width = `${item.width}%`;
    el.style.height = item.height !== undefined ? `${item.height}%` : 'auto';
    el.style.opacity = String(item.opacity);
    el.style.zIndex = String(item.zIndex);
    el.style.transform = item.rotation ? `rotate(${item.rotation}deg)` : 'none';
    el.style.transition = smooth && !options.interactive && !reducedMotion
      ? 'left 50ms linear, top 50ms linear, width 50ms linear, transform 50ms linear'
      : 'none';
    el.dataset.locked = String(item.locked === true);
    el.dataset.author = item.author;
  }

  function syncItem(item: BoardItem, smooth: boolean) {
    let record = nodes.get(item.id);
    if (record && record.kind !== item.kind) {
      record.content.replaceChildren();
      record.kind = item.kind;
      record.url = undefined;
      record.el.dataset.boardItemKind = item.kind;
    }

    if (!record) {
      const el = doc.createElement('div');
      el.className = 'overlay-mod-board-item';
      el.dataset.boardItemId = item.id;
      el.dataset.boardItemKind = item.kind;
      Object.assign(el.style, {
        position: 'absolute',
        boxSizing: 'border-box',
        transformOrigin: 'center center',
        touchAction: 'none',
      });

      const content = doc.createElement('div');
      content.className = 'overlay-mod-board-content';
      Object.assign(content.style, {
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
      });
      el.append(content);
      stage.append(el);
      record = { el, content, kind: item.kind };
      nodes.set(item.id, record);
    }

    const { el, content } = record;
    applyBox(el, item, smooth);

    if (item.kind === 'text') {
      let body = content.querySelector<HTMLElement>('.overlay-mod-board-text');
      if (!body) {
        body = doc.createElement('div');
        body.className = 'overlay-mod-board-text';
        Object.assign(body.style, {
          width: '100%',
          boxSizing: 'border-box',
          whiteSpace: 'pre-wrap',
          overflowWrap: 'anywhere',
          lineHeight: '1.25',
          padding: '0.35em 0.55em',
          borderRadius: '0.35em',
          textShadow: '0 2px 6px rgba(0, 0, 0, 0.78)',
          fontWeight: '600',
        });
        content.replaceChildren(body);
      }
      if (body.textContent !== item.text) body.textContent = item.text;
      body.style.fontSize = `${item.fontSize}cqmin`;
      body.style.fontFamily = MOD_BOARD_FONT_STACKS[item.fontFamily];
      body.style.color = item.color;
      body.style.background = item.background ?? 'transparent';
      body.style.textAlign = item.align;
    } else {
      let img = content.querySelector<HTMLImageElement>('img.overlay-mod-board-image');
      if (!img || record.url !== item.url) {
        img = doc.createElement('img');
        img.className = 'overlay-mod-board-image';
        img.alt = item.alt;
        img.draggable = false;
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        const proxy = win?.location?.origin === 'https://myrqyry.github.io'
          ? getEmotePixelProxyUrl(item.url)
          : null;
        if (proxy) {
          img.addEventListener('error', () => {
            img!.crossOrigin = 'anonymous';
            img!.src = proxy;
          }, { once: true });
        }
        img.src = item.url;
        Object.assign(img.style, {
          display: 'block',
          width: '100%',
          height: item.height !== undefined ? '100%' : 'auto',
          objectFit: 'contain',
          pointerEvents: 'none',
        });
        content.replaceChildren(img);
        record.url = item.url;
      } else {
        if (img.alt !== item.alt) img.alt = item.alt;
        img.style.height = item.height !== undefined ? '100%' : 'auto';
      }
    }
  }

  function renderState(state: ModBoardState, smooth: boolean) {
    stage.dataset.frozen = String(state.frozen);
    stage.dataset.format = state.format;
    stage.dataset.epoch = String(state.epoch);
    const present = new Set(state.items.map(i => i.id));
    for (const [id, record] of nodes) {
      if (!present.has(id)) {
        record.el.remove();
        nodes.delete(id);
      }
    }
    for (const item of state.items) syncItem(item, smooth);
  }

  return {
    wrapper,
    stage,
    render(state: ModBoardState, smooth = true) {
      if (disposed) return;
      lastState = state;
      lastSmooth = smooth;
      if (visibility && !visibility.visible()) return;
      renderState(state, smooth);
    },
    elementFor(id: string) {
      return nodes.get(id)?.el;
    },
    setBroadcastInsets(insets: BroadcastInsets) {
      if (disposed) return;
      applyBroadcastInsets(wrapper, insets);
      const { top, right, bottom, left } = insets;
      wrapper.style.padding = (top || right || bottom || left)
        ? `${top}% ${right}% ${bottom}% ${left}%`
        : '';
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubMotion();
      visibility?.dispose();
      nodes.clear();
      wrapper.remove();
    },
  };
}
