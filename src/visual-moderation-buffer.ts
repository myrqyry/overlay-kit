/** A short, bounded presentation-only admission window. Never delay the transport
 * or moderation events themselves. Each owner clears its pending work on teardown. */
export const VISUAL_MODERATION_DELAY_MS = 1000;
const MAX_PENDING_VISUALS = 256;

export function createVisualModerationBuffer<T>() {
  const pending = new Map<ReturnType<typeof setTimeout>, T>();
  const cancelWhere = (matches: (value: T) => boolean) => {
    for (const [timer, value] of pending) {
      if (!matches(value)) continue;
      clearTimeout(timer);
      pending.delete(timer);
    }
  };
  return {
    hold(value: T, release: () => void): boolean {
      // Drop newest rather than releasing unmoderated work early under pressure.
      if (pending.size >= MAX_PENDING_VISUALS) return false;
      const timer = setTimeout(() => {
        if (!pending.delete(timer)) return;
        release();
      }, VISUAL_MODERATION_DELAY_MS);
      pending.set(timer, value);
      return true;
    },
    cancelWhere,
    clear: () => cancelWhere(() => true),
  };
}
