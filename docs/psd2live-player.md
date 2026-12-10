# Portable character player

This opt-in standalone transparent browser source uses the canonical
Lil Local `packages/psd2live-player` static distribution. No duplicated
renderer implementation is maintained in Overlay Kit. The files in
public/vendor/psd2live-player are a generated, hash-manifested snapshot.
Refresh with the canonical package's scripts/export-static.mjs script.
The PSD2Live engine is MIT, with upstream and runtime dependency notices
included. No character models are shipped.

Use the Control Room's character-player icon to open the reactive source, or its Manual character player link for standalone controls. Choose a trusted .p2lrt.
Motion, expression, pointer gaze and mouth controls are local.
For streaming, serve a private rig alongside the local player and use
`player.html?model=./my-character.p2lrt&motion=Idle&clean=1`.
The model query is same-origin HTTP(S) only; no arbitrary remote imports.
Clean mode hides controls. The manual player remains transport-free;
the separate reactive source below uses Chatbus. Audio signals and the
existing per-viewer avatar scene are not wired to this rig. Do not put private model files
in tracked public assets. Unload frees the rig and graphics resources.
This is not an untrusted-rig sandbox.

Native OBS CEF performance and actual platform delivery remain unqualified.

## Verification (2026-12-06)

Six focused HTTP tests, including snapshot integrity and JS/WASM MIME
types, and TypeScript passed. A real isolated Overlay Kit loopback host
served the private Forma model from temporary external storage; Chromium
rendered 243,797 visible pixels at 640×800, transparent corner,
hidden controls and no external requests. See tests/psd2live-browser-smoke.py.
The browser was SwiftShader, not actual OBS CEF; no live installation,
chat reaction wiring or deployment was performed.

## Chat-reactive single character

The Control Room character icon opens `character.html`. Choose a local
.p2lrt or a same-origin URL; use `character.html?model=./private.p2lrt&clean=1`
as an OBS browser source when the private model is served beside the
page in the local output directory (not tracked public assets).

The source subscribes only to the already configured local Chatbus
relay via connectLiveSource. No credentials, platform connection,
remote script or editor dependency. The existing normalized social
celebration gate handles raid, subscription, gift, cheer and train
events. Live chat/emotes have bounded deduplication and cooldown;
replays are ignored, social events may preempt ordinary reactions.
Only actual authored clip/expression names are selected. Reactions
expire after 1.8 seconds, no queue or per-viewer GPU instance.
Visibility changes, source clear and disconnect reset the reaction.
One timer, one connection and one iframe retire on pagehide.

Real isolated built-page/loopback relay smoke, with synthetic normalized
upstream fixture events (not a live account), confirmed chat and
subscription motion/expression calls, duplicate/burst suppression,
neutral recovery and transparency. The first run exposed a dark/light
iframe color-scheme mismatch; matching the schemes restored the alpha
corner. Browser uses SwiftShader, not native OBS CEF. Pixel difference
includes idle motion, not an isolated reaction magnitude. No actual
provider or per-viewer rig integration, deployment or installation.

### Authored social choreography

Reactions prefer the rig's actual named gestures: Wave/Greet for raids,
Bow for subscriptions, Jump/Cheer for cheers, Dance/Cheer for Hype
Trains, and Bounce/Jump for emotes. Missing choices fall back to authored
Nod, or expression-only if no matching motion exists. The dwell is
clamped to 1.8–4 seconds using the authored clip duration plus 250 ms;
ordinary chat cannot interrupt an active longer celebration. Existing
social deduplication and priority apply. No extra timer or queue.
The fixture rigs contain Nod but not the specialized social animations;
the alternative selection and dwell are unit-tested, and the real
built-page/relay smoke passed the Nod fallback, preemption, burst
suppression, transparency and neutral recovery. No live provider or
native OBS CEF qualification.

Forma-generated gesture qualification: the isolated built-page/loopback
relay smoke accepts `--generated` with a model containing Greet, Bow
and Cheer. It verifies the currently evaluated WASM clip names on
subscription, raid and cheer fixture events, including neutral release.
The supplied private generated fixture passed all three. This is not
a live provider or native OBS CEF test; no private artwork is bundled.
