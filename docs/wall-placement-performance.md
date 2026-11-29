# Wall placement batching

2026-11-28 — follow-up to the Rust/WASM wall physics experiment.

## Evidence and implementation

The actual Emote Wall renderer interleaved size/motion/spawn updates
with layout reads and position writes for each sprite. A combined size
and spawn edit at 300 sprites triggered 300 browser layout passes.
This is a different workload from steady-state collision arithmetic.

In createEmoteWall, placement invalidations now coalesce by sprite ID.
A configure call applies all appearance changes, then synchronously
reads root and sprite dimensions in one batch and writes placements.
ResizeObserver callbacks queue the same batch in a microtask.
Removed sprites leave the pending set; disposed walls do no queued
geometry reads. Existing position formulas, collision relocation,
constellation anchors, artwork and exit lifecycle are preserved.

## Reproduce

```sh
node tests/benchmarks/physics/wall-render-bench.mjs
node tests/manual/wall-collision-geometry-smoke.mjs
```

Uses local Chromium/Playwright and Vite with refreshed dependency cache.
The benchmark uses the actual wall renderer, decoded local SVG fixtures
with varying aspect ratios, cut-paper material and halo finish, a 1600
by 900 wall in a 1920 by 1080 viewport, and five alternating 48/64px
size edits with edges spawn. Chrome DevTools Protocol Performance
metrics report layout count and duration. Headless Chromium
158.0.8127.88 on Ryzen 7 7700, one before and one after run; medians of
five edits within each run:

| Emotes | Before edit ms | After edit ms | Before layouts | After layouts |
|---:|---:|---:|---:|---:|
| 40 | 1.6 | 0.5 | 40 | 1 |
| 150 | 14.3 | 2.2 | 150 | 2 |
| 300 | 51.4 | 3.6 | 300 | 2 |

At 300 sprites, CDP layout duration median dropped from 46.308 to
1.595 ms. No claim of a 14x FPS increase: this measures a synchronous
appearance edit plus layout flush, not full application frame latency,
GPU compositing, real emote decoding, or native OBS. Exploratory steady
RAF measurements do not establish rendering throughput and are not
used for the speedup claim. Native OBS/lower-power systems remain
unmeasured. The existing geometry smoke separately proves actual motion,
containment, resized artwork and zero steady geometry reads with
100 sprites, before and after resize.

Two regression tests exercise combined configuration read-before-write
ordering, deduplicated observer delivery and cancellation for removed
artwork. Typecheck, 808 tests across 155 files, Pages/normal/portable
builds and actual geometry smoke passed. No new dependencies or WASM
integration. No deployment.
