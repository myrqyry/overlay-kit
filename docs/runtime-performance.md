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

The workload sends one normalized synthetic message to each of three actual
renderers in the same document, each in a visible 640x360 panel at DPR 1.
Chat: 50 active messages, 6 s lifetime, floating nameplates, name-paint fills
and outlines, 18 px text, Typewriter. Wall: 100 active emotes, 6 s lifetime,
32 px size, collision, shrink exits. Avatars: 60 viewers with names, 38 px
size; 120 cycling synthetic identities. Bundled sample emotes, paints and
badges and the real overlay stylesheet are used. These settings intentionally
exercise expensive optional effects; they are not the default configuration.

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
