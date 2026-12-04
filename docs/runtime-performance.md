# Overlay runtime performance

## Repeatable synthetic stress harness

From the repository root:

```sh
STRESS_SECONDS=12 STRESS_RATES=5,25,80 STRESS_OUTPUT=/tmp/overlay-stress.json node tests/manual/runtime-stress.mjs
```

Requires the existing Vite development dependencies, a Chromium executable
(default `/usr/bin/chromium`, override `BROWSER_BIN`) and Playwright (override
`PLAYWRIGHT_ENTRY` with an absolute path to its installed JS entrypoint; the
default matches the developer workspace's sibling neural-field-notes project).
The harness launches a separate headless browser, opens a fresh page for each
rate and closes it afterwards. External network requests are blocked. No OBS
settings, live connection, account, or provider data is used.

The workload sends one normalized synthetic message to each of three message-driven
renderers in the same document, each in a visible 640x360 panel at DPR 1.
Chat: 50 active messages, 6 s lifetime, floating nameplates, name-paint fills
and outlines, 18 px text, Typewriter. Wall: 100 active emotes, 6 s lifetime,
32 px size, collision, shrink exits. Avatars: 60 viewers with names, 38 px
size; 120 cycling synthetic identities. Bundled sample emotes, paints and
badges and the real overlay stylesheet are used. These settings intentionally
exercise expensive optional effects; they are not the default configuration.
By default, a fourth panel runs Events with a bounded eight-alert queue,
roughly two synthetic alerts per second and one poll progress update per
second. Set STRESS_EVENTS=0 for the historical three-panel workload.
Event chimes are disabled. Alert admission can intentionally drop queued
alerts; the message delivery count is calls to the renderer APIs, not a
count of every item visually displayed.

The runner records delivered messages and actual rate, frame callback intervals
(p50/p95/p99/max), synchronous receive costs, Long Tasks API observations, sampled
peak active/DOM counts, tracked timer/RAF/resize subscriptions, CDP layout
counts and renderer task duration, JS heap after explicit garbage collection,
and page errors. It asserts bounded active counts and zero tracked timers,
RAF callbacks, observer targets and owned DOM after disposal. The avatar
canvas and two root resize subscriptions may remain while cleared scenes are
still mounted; disposal releases them.

Frame intervals are RAF scheduling measurements, not GPU presentation FPS.
Peak counts are sampled every 250 ms; sampling itself has some cost. CDP task
duration includes sampling and cleanup. JS heap figures include runtime
warm-up, caches and instrumentation; they are not proof of a leak or of its
absence. The run does not measure network throughput, OBS CEF, GPU utilization,
or encoder performance. Use longer repeated runs and a quiet host for
comparative measurements. The harness records host load averages and Git state.

## Initial baseline: 2026-11-27

Ryzen 7 7700 (16 logical CPUs), Linux Mint, Chromium 158.0.8127.88, 12 seconds
per rate. This was a heavily loaded desktop with concurrent OBS instances
and build processes. The observed one-minute load average reached 72.76.
No other processes were stopped. The source was 10b4d56 with the
disabled-Constellation GSAP cleanup fix applied.

| Target messages/s | Delivered | Actual messages/s | RAF p50 | RAF p95 | RAF p99 | Long tasks | Peak chat / wall / avatars |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 5 | 60/60 | 5.00 | 16.7 ms | 16.8 ms | 33.4 ms | 2 | 30 / 30 / 60 |
| 25 | 300/300 | 24.99 | 33.3 ms | 66.7 ms | 116.6 ms | 25 | 50 / 100 / 60 |
| 80 | 960/960 | 79.72 | 33.4 ms | 83.3 ms | 116.7 ms | 28 | 50 / 100 / 60 |

All three runs passed cleanup and active-cap assertions, with no uncaught page
errors. Wall DOM peaks (31, 108, 128) include bounded retiring sprites in
addition to active sprites. See the [raw results](benchmarks/2026-11-27-loaded-desktop.json).

An initial short 25 msg/s probe before the fix exposed a remaining scheduled
RAF after disposal: the disabled Constellation path called GSAP on ordinary
sprite removal, waking the shared ticker. Regression coverage now confirms
that transform cleanup is not invoked if the field never owned the sprite.
The three full runs after the correction released all tracked RAF callbacks.

Delivery is reliable under this particular workload, but smooth rendering at
higher rates is not established. A quiet-host, per-view/profile comparison
and native OBS CEF measurements are outstanding. Do not infer a measured
before/after frame-rate improvement from these runs.

## Four-view baseline: 2026-11-28

Same desktop and Chromium version, production renderer modules loaded via
Vite, offline sample artwork, 1280x720 DPR1, four 640x360 panels. The host
load was substantially lower than the previous loaded-desktop run
(one-minute averages 2.68–4.15). No other processes were stopped.
The benchmark was run against 85e1864 with the expanded harness only.

| Target msg/s | Duration | Delivered | Actual msg/s | RAF p95 ms | RAF p99 ms | Long tasks | Peak wall DOM |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 5 | 12 s | 60/60 | 5.00 | 16.7 | 16.8 | 1 | 31 |
| 25 | 12 s | 300/300 | 24.99 | 16.7 | 16.8 | 0 | 105 |
| 80 | 12 s | 960/960 | 79.97 | 16.8 | 16.8 | 0 | 117 |
| 150 | 8 s | 1200/1200 | 149.79 | 16.7 | 16.8 | 0 | 131 |
| 300 | 8 s | 2400/2400 | 299.40 | 16.7 | 16.8 | 0 | 173 |

All five runs reached the intended message count, kept chat <=50,
wall <=100, avatars <=60 and pending alerts <=8, and displayed a poll.
No page errors. Clear left the mounted empty renderer shells and two
root resize subscriptions; disposal reduced owned DOM, tracked timers,
RAF callbacks and resize targets to zero. At 300/s, CDP renderer task
duration was 8001 ms during an 8016 ms arrival interval plus sampling/
cleanup: considerable saturation despite the favorable RAF intervals.
Retiring wall sprites add to the active limit; 173 wall elements were
observed at 300/s. This is not a demonstrated sustainable rate, nor proof
that every item appeared on screen. Do not interpret RAF callbacks as
presented frames or infer a speedup versus the heavily loaded baseline.

Raw reports: [5/25/80](benchmarks/2026-11-28-four-views.json)
and [150/300](benchmarks/2026-11-28-four-views-overload.json).
The test is a short synthetic same-document workload, not four independent
OBS browser sources or live provider/animated artwork stress. Full
native OBS/CEF, encoder and slower-device qualification remain open.
No production runtime changes in this checkpoint.

### Mounted chat paint geometry (audit #2)

A view-owned frame queue coalesces paint/notch invalidations per mounted row. Border-box measurements for the entire batch precede border writes; notch measurements follow those writes and precede clip writes. Late identity and size updates share this path; unpainted rows need no geometry frame. Removal cancels pending work, and direct renderer helpers remain synchronous. The no-animation-frame fallback computes geometry immediately.

Chromium smoke (`node tests/manual/resize-pool-smoke.mjs`): a synchronous burst of 50 floating outlined rows caused zero row computed-style reads during admission, 100 in the first animation frame, and all 50 notches were initialized by that frame. Resize and structural changes retained one observer per view and released all targets on disposal. The paint-outline geometry smoke covered 17 cases at each DPR 1, 1.25 and 2 with zero measured outline/fill bounding-box offset. These are geometry and scheduling measurements, not a benchmark of FPS, CPU consumption or native OBS CEF.

### Shared reduced-motion preference

Existing TypeScript motion consumers use one lazily created media query per browser window. Active owners share one native change listener and an event-backed boolean, released when the last owner unsubscribes. Inactive queries read the live value. This avoids repeated native matches reads in animation callbacks; a Chromium smoke reproduced suppressed change notifications while those reads occurred, then verified native media preference changes with the event-backed cache. Constellation and collision stop/reset/resume, recursive and ink effects share the preference lifecycle, active typewriter and scramble reveal the text, and reflow cancels outstanding animation work. No new timers or frame loops. This does not add a new reduced-motion policy to avatars or interrupt already-started cinematic timelines. CSS media rules remain independent. The browser fixture uses three real source documents and records one query per document; native OBS CEF is not qualified.

### Missing Unicode emoji artwork

Chat and Wall Unicode emoji renderers use a shared per-document-runtime negative cache for pinned provider SVG URLs. A failed load preserves the original native grapheme. Later messages avoid requesting that URL for five minutes; a successful in-flight load clears the failure and the oldest failure is evicted once the 512-entry bound is reached. No retry timer or persistent storage is used. This is a cooldown after observed failure, not in-flight request deduplication or a cross-document cache. Chromium interception verified one failed request, 25 subsequent native fallbacks, alternate-provider isolation and successful retry after expiry.
