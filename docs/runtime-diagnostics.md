# Runtime diagnostics

Append `&debug=1` to an existing browser-source URL (or `?debug=1` if
there is no query). This is a diagnostic-only flag, not a saved editor
appearance setting. It works with the Chat, Wall, Avatars and Events
source entries. Remove the flag to return to a clean broadcast output.
The panel is drawn into the browser source, so use a test scene rather
than a live scene if you do not want viewers to see it.

For an isolated wall without live chat:

```text
wall.html?live=0&debug=1
```

The small top-right panel reports:

- Browser requestAnimationFrame callbacks per second, measured over the
  last completed approximately one-second window.
- Median, 95th and 99th percentile and worst inter-callback interval,
  using at most the most recent 250 intervals from that window.
- Slow gaps: sampled intervals greater than 1.5 times that window's
  median. A consistently slow source can have zero slow gaps.
- Scene active count; Events includes the pending alert queue.
- Browser Long Tasks API count and aggregate duration when available.
- Approximate JavaScript heap MiB if the browser exposes it.

These are browser scheduling observations, not OBS compositor FPS, GPU
timing, exact dropped-frame counts, or process-wide memory measurements.
Some browsers throttle requestAnimationFrame, even in visible sources.
Unsupported memory and long-task readings display n/a.

The normal source creates no diagnostics DOM, RAF, observer or sampling
buffer. Debug mode owns one RAF, a fixed 250-entry sample ring and an
optional PerformanceObserver. The text and active-count readout refresh
only once per second. No network telemetry, chat-content retention, GPU
readback or per-frame DOM geometry queries. Hidden documents stop sampling
and reset the sample window on visibility recovery; pagehide disposes the
panel, listener and observer. The existing portable runtime recognizes
the flag if present in its embedded query; the editor does not expose
or persist a diagnostic option.

## Qualification (2026-11-29)

- Three unit tests: explicit opt-in, percentile/slow-gap calculation,
  bounded ring, hidden/resume, idempotent dispose.
- Actual hosted build in Chromium: each of the four source entries
  sampled at about 60 callbacks/s with p95 16.7–16.8ms in an empty
  offline scene. An injected 150ms main-thread timer task appeared as
  one 150ms long task, p99/worst 133.4ms, 53.1 callbacks/s in that window.
  Disabled sources had no HUD; pagehide removed it.
- Isolated Linux OBS 32.2.0 / CEF 127, software rendering, two 320x240
  recursive Wall sources: both reported three active heads and
  10.0 callbacks/s (100.1ms p95) in this temporary test environment,
  visible feedback pixels, and successful effect disable with heads
  retained. This is not a general OBS performance claim or evidence
  of a regression: source scheduling/settings and the environment
  affect callback cadence. The initial fixture included seeded preview
  art; the test now uses live=0 and exactly three synthetic heads.
- Full automated suite, typecheck, hosted and Pages/portable builds.

Reproduce:

```sh
pnpm build
node tests/manual/runtime-diagnostics-smoke.mjs
pnpm build:pages
python3 tests/manual/shared-browser-obs-smoke.py --mode recursion --diagnostics
```

Inspired by the diagnostic capabilities in ChatYX
(https://github.com/ruinateam/ChatYX); independently implemented with no
GPL source imported. Native hardware-accelerated OBS, other OSes,
standalone file runtime verification and loaded-scene comparative
performance measurements remain separate qualification work.

## Local event inspector

Start the local relay with `OVERLAY_EVENT_INSPECTOR=1 pnpm live` and open
the printed event inspector URL (default http://127.0.0.1:5219/event-inspector.html).
The inspector is a separate read-only local tool, not a browser source or
a cloud dashboard. It uses the existing relay and does not open another
WebSocket or request provider subscriptions.

Source health shows connection state, emote/badge readiness and confirmed
Twitch EventSub types where the adapter reports them. The recent-signal
table shows the last 100 normalized social signals (not raw provider
packets), their source and explicit live/replay/test/unspecified origin.
Queued, filtered and failed refer to the existing WebSocket send path:
accepted into the send path, excluded by topic, or refused respectively.
Initial replay on new connections is excluded. These are not client
rendering or downstream automation acknowledgements. Quiet sources need
not be unhealthy, and unreported subscription evidence is not a failure.

The opt-in GET /api/live/inspector returns an in-memory metadata-only
snapshot with no viewer names, message text, actor IDs, raw event payloads
or provider error strings. It is loopback Host/origin restricted, not
available in hosted/portable builds, and resets with the local server.
Pause freezes the display, not the underlying observations; filtering is
local. No synthetic-event injection or live automation mutation is exposed.

Tests: `pnpm exec vitest run tests/event-inspector.test.ts` and, after a
local build, `pnpm exec tsx tests/manual/event-inspector-smoke.mjs`.
