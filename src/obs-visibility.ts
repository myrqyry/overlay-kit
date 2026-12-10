/** One read-only OBS visibility subscription per document, shared by renderers.
 * 'Active' is not visibility: Studio Mode Preview must keep rendering.
 * OBS getStatus reports output status, not the current source's visibility. */
type Listener = () => void;
interface SurfaceState {
  listeners: Set<Listener>;
  visible(): boolean;
  dispose(): void;
}
const surfaces = new WeakMap<Document, SurfaceState>();

export function observeSurfaceVisibility(doc: Document, changed: Listener) {
  let state = surfaces.get(doc);
  if (!state) {
    const win = doc.defaultView;
    const nativePause = new URLSearchParams(win?.location.search).get('obsPause') !== '0';
    let showing = true;
    const listeners = new Set<Listener>();
    const visible = () => !doc.hidden && showing;
    let previous = visible();
    const reconcile = () => {
      const next = visible();
      if (next === previous) return;
      previous = next;
      for (const listener of [...listeners]) if (listeners.has(listener)) listener();
    };
    const obsVisibility = (event: Event) => {
      const value = (event as CustomEvent<{visible?: unknown}>).detail?.visible;
      if (typeof value !== 'boolean') return;
      showing = value;
      reconcile();
    };
    doc.addEventListener('visibilitychange', reconcile);
    if (nativePause) win?.addEventListener('obsSourceVisibleChanged', obsVisibility);
    state = { listeners, visible, dispose() {
      doc.removeEventListener('visibilitychange', reconcile);
      if (nativePause) win?.removeEventListener('obsSourceVisibleChanged', obsVisibility);
      surfaces.delete(doc);
    } };
    surfaces.set(doc, state);
  }
  const owner = state;
  const listener = () => changed();
  owner.listeners.add(listener);
  return { visible: owner.visible, dispose() {
    if (owner.listeners.delete(listener) && !owner.listeners.size) owner.dispose();
  } };
}
