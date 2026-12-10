# OBS source visibility

Overlay Kit automatically suspends continuous visual work when a browser source
is hidden in OBS or its document is hidden. The source remains mounted; incoming
messages, moderation, scene expiry, and transport connections retain their usual
lifecycles. OBS's "Shutdown source when not visible" and "Refresh browser when
scene becomes active" settings must remain disabled if retaining state is desired.

The shared document visibility adapter listens to the OBS
`obsSourceVisibleChanged` event (`detail.visible`) and ordinary
`visibilitychange`. It deliberately does not use program-active state:
a source that is showing in Studio Mode Preview should continue rendering.
OBS's `getStatus` reports output status rather than source visibility.
See [OBS Browser API](https://github.com/obsproject/obs-browser#register-for-event-callbacks).

The continuous owners covered are avatar canvas animation, collision physics,
Constellation's GSAP ticker subscription, recursive trails, Boiling Ink's
125 ms filter timer and the optional runtime diagnostics HUD. On resume, the
owners restart at most once and do not simulate elapsed hidden frame time.
Recursion clears its previous trail history on suspension. Hidden arrivals,
moderation and capacity/expiry work are not suspended. CSS effects, media
decoders, alert timers and one-shot animation lifecycles are not globally frozen.

For an edge-case hosted source, append `obsPause=0` to its URL to ignore native
OBS visibility events; ordinary document-hidden behavior still applies. The
default is automatic, with no new editor setting or connection required.

## Verification

Run `pnpm test tests/obs-visibility.test.ts` for lifecycle regressions and
`pnpm build:pages && python3 tests/manual/obs-visibility-smoke.py` for an isolated
Linux OBS smoke. The latter starts a temporary OBS profile under Xvfb in safe mode,
uses a local-only synthetic scene controller, switches the actual program scene,
and observes production recursive-wall, ink and diagnostic state. It never edits
the user's OBS profile or connects to a real chat provider.

On OBS 32.2 / CEF 127, the probe observed 2 pending renderer RAFs and 1 ink timer
while showing, 0 RAFs and 0 ink timers while hidden, and 2 RAFs / 1 timer after
returning. The synthetic emote admitted while hidden was still present on return
(1 → 2 heads), and diagnostics resumed at 30 callbacks/s. This is a lifecycle
qualification, not a measurement of total CPU/GPU savings, real-provider
continuity or all stage/export topologies.
