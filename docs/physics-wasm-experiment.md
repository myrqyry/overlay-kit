# Wall physics: Rust/WebAssembly experiment

2026-11-28 — test-only checkpoint, based on production solver at 2949ab0.
No production selection, asset, loader, dependency, or build change.

## Reproduce

Run from the repository with Rust (wasm32-unknown-unknown installed),
Node, Chromium and Playwright:

```sh
node tests/benchmarks/physics/run-wall-bench.mjs --baseline
node tests/benchmarks/physics/run-wall-bench.mjs
```

BROWSER_BIN and PLAYWRIGHT_ENTRY may point to existing installations;
the default Playwright path follows existing local browser smoke scripts.
BENCH_TMPDIR may point to a writable temporary directory (e.g. /dev/shm).
The harness builds an ES module from the actual TypeScript solver and a
standalone Rust cdylib in temporary files, serves loopback only, and
cleans its own files and browser instance. No third-party Rust crates,
CDN calls or account access. Normal builds/tests do not require Rust.

## Method

Rust 1.93.1, optimized wasm32 build with LTO, AMD Ryzen 7 7700, Linux
Chromium 158.0.8127.88 headless. Scene 1920 x 1080, varied rectangular
emotes, deterministic fixtures, 1/60 s dt. 40 default, 150 intermediate,
300 current UI maximum, clustered 300, 1000 stress-only. Rust matches
the existing two-pass sweep-and-prune algorithm and stable ordering for
equal X. A persistent 1024-body f64 buffer and one synchronous call per
step; timed region includes JS object packing and unpacking.
Experiment assumes finite bodies and one non-reentrant synchronous
caller; the bounded export rejects oversized batches.

462,960 comparisons per run against the production solver over 120
steps in each of five scenarios, including tiny viewport, coincident
starts, rectangular artwork, dense/sparse scenes, empty and negative,
long, non-finite time deltas. Exact numeric equality on tested finite
values (maximum absolute error zero); not proof for every possible input.

32 alternating-order timed batches after 180 warmup steps per
algorithm; 120 steps per compute batch, 16 steps per DOM batch.
Reset each sample to the same initial positions outside timing.
DOM case writes individual CSS translates using the real formatting
pattern and reads offsetWidth to flush pending style/layout.
This is a controlled synthetic DOM workload, NOT full application
frame latency, GPU paint/compositing, OBS CEF, or live emote decoding.
Percentiles are of per-step batch averages, not individual frame tails.
Three independent Chromium runs; table shows median across runs.
Initialization 0.4–0.6 ms for local already-fetched bytes; WASM 22,283
bytes, no network loading cost measured.

| Emotes | Workload | TS p50 ms | TS p95 ms | Rust p50 ms | Rust p95 ms |
|---:|---|---:|---:|---:|---:|
| 40 | compute | .0042 | .0083 | .0017 | .0025 |
| 40 | + DOM | .0813 | .0938 | .0813 | .1125 |
| 150 | compute | .0267 | .0358 | .0108 | .0150 |
| 150 | + DOM | .2937 | .3688 | .2750 | .3875 |
| 300 | compute | .0792 | .0958 | .0400 | .0475 |
| 300 | + DOM | .6000 | .7375 | .5500 | .6438 |
| 300 | clustered compute | .1667 | .1758 | .1250 | .1400 |
| 300 | clustered + DOM | .7688 | 1.1313 | .7250 | .9438 |
| 1000 | compute, stress only | .9233 | .9633 | .7192 | .7675 |

At 300 normal emotes compute speedup 1.92–1.98x across runs;
DOM-inclusive speedup 1.08–1.09x (about .05 ms per step).
At 40 default emotes the DOM-inclusive median is unchanged.
Dense compute 1.32–1.33x; 1000 stress 1.26–1.29x.

## Decision

Keep the working Rust source and reproducible comparison as an
experiment; don't add WASM to shipping wall runtime yet. Absolute
CPU savings are small on this machine relative to DOM work and a
16.7 ms 60 Hz budget. No claims of real FPS increase. Next inspect
actual wall frame path and style writes, including expensive artwork,
CEF and slower hardware. Avatar spacing is an independent candidate;
its maximum is 80 actors and needs its own evidence. If a future
benchmark earns integration, retain TS fallback, lazy loading,
bounded memory, portable HTML support, and qualify end-to-end frames
in Chromium and native OBS. No Rust runtime needed by users.

Typecheck and existing ten wall-collision tests passed.

All 806 automated tests across 155 files also passed.
