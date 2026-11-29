# Avatar rendering performance

2026-11-28 — follow-up to wall placement performance (e25d75c).

The actual avatar world at the 80-viewer maximum takes about .009–.010
ms per step on Ryzen 7 7700 / headless Chromium 158.0.8127.88.
Canvas command submission dominates the measured synchronous scene
step. A Rust world port is not justified by this evidence.

The scene now caches unchanged name and thought text widths by font
and label, with a 256-entry FIFO bound. Font loading completion/error,
explicit scene clear and disposal invalidate the cache. Font listeners
are removed on disposal. Appearance, position, actor logic, drawing
commands, and renderer lifecycle otherwise stay the same.

## Reproduce

```sh
node tests/benchmarks/physics/avatar-render-bench.mjs
AVATAR_BASELINE=e25d75c node tests/benchmarks/physics/avatar-render-bench.mjs
BENCH_DPR=2 AVATAR_BASELINE=e25d75c node tests/benchmarks/physics/avatar-render-bench.mjs
```

The baseline is served by a test-only Vite module from committed source
without changing the checkout. Actual canvas and renderer, offline
deterministic synthetic viewer messages, 1200x600 scene, manually
driven RAF, 180 warmup steps and 30 batches of 12 steps per sample.
Three alternating-order comparisons within a browser session.
Times below are medians across the three comparisons (milliseconds).

| DPR | Population | Before p50 | After p50 | Before p95 | After p95 |
|---:|---:|---:|---:|---:|---:|
| 1 | 24 | .1583 | .1500 | .2250 | .1833 |
| 1 | 80 | .5333 | .5000 | .7833 | .7583 |
| 2 | 24 | .1500 | .1333 | .1917 | .1667 |
| 2 | 80 | .5250 | .5417 | .7167 | .6917 |

All 28,800 repeated main-canvas measureText calls for 80 themed
viewers over 360 measured frames were eliminated after warmup in
every comparison. The timing effect is modest and mixed, particularly
at DPR2; no guaranteed frame-time or FPS improvement. The first
separate-run comparison was inconclusive. This benchmark measures
synchronous simulation and command submission, not GPU completion,
compositing or OBS frame latency.

Seven actual canvas snapshots per DPR, including thought bubbles,
rename, viewport resize, size and palette changes, and removal,
were byte-identical between baseline and optimized renderer:
2,304,000 RGBA bytes at DPR1 and 9,216,000 at DPR2; maximum difference
zero. These samples are not a proof for all fonts and inputs.

Two regression tests cover font-specific caching, changed labels,
bounds, font loading invalidation and clear. All 810 tests across
155 files, typecheck and normal/Pages/portable builds passed.
Retained as a small bounded work-elimination optimization, not a
large performance claim. No Rust runtime, new dependency, native OBS
or low-power hardware qualification, push or deployment.
