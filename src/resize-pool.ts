/** One native observer per view. Independent subscriptions can share a target;
 * callbacks watching several targets run once per delivery. No global registry. */
export function createResizePool() {
  type Subscription = { run: () => void; active: boolean };
  const targets = new Map<Element, Set<Subscription>>();
  const Constructor = typeof ResizeObserver === 'undefined' ? undefined : ResizeObserver;
  let observer: ResizeObserver | undefined;
  return {
    available: !!Constructor,
    subscribe(elements: readonly Element[], run: () => void): () => void {
      if (!Constructor || !elements.length) return () => {};
      observer ??= new Constructor(records => {
        const pending = new Set<Subscription>();
        for (const {target} of records)
          for (const subscription of targets.get(target) ?? []) pending.add(subscription);
        for (const subscription of pending)
          if (subscription.active) subscription.run();
      });
      const subscription = {run, active: true};
      const unique = new Set(elements);
      for (const element of unique) {
        let subscriptions = targets.get(element);
        if (!subscriptions) {
          subscriptions = new Set();
          targets.set(element, subscriptions);
          observer.observe(element);
        }
        subscriptions.add(subscription);
      }
      return () => {
        if (!subscription.active) return;
        subscription.active = false;
        for (const element of unique) {
          const subscriptions = targets.get(element);
          subscriptions?.delete(subscription);
          if (subscriptions && !subscriptions.size) {
            targets.delete(element);
            observer?.unobserve(element);
          }
        }
        if (!targets.size) observer?.disconnect();
      };
    },
  };
}
export type ResizePool = ReturnType<typeof createResizePool>;
