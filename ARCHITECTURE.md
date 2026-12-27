# Overlay Kit — architecture map

Developer and coding-agent orientation for the source tree. This is a map, not a
second rulebook: project rules live in `AGENTS.md`, boundary and self-hosting
details in `TECHNICAL.md`, feature guides in `docs/`, and private project
continuity in `.meristem/PROJECT.md`.

## Layout

`src/` is deliberately flat: roughly 190 modules plus `src/shared/` (7 modules).
Domain boundaries are **filename prefixes, not folders**. Root HTML files
(`chat.html`, `wall.html`, `avatars.html`, `events.html`, `stage.html`, …)
are thin page shells; `demo/`, `server/`, `api/`, `public/`, `scripts/` and
`tests/` hold the studio, relay, hosting and verification surfaces.
`vendor/chatbus/` is a pinned, tracked Chatbus snapshot (`UPSTREAM_COMMIT`).

## Module map (by filename prefix)

| Domain | Prefix / files | Responsibility |
| --- | --- | --- |
| Core scene & lifecycle | `scene.ts`, `admission.ts`, `resize-pool.ts`, `frame-ingestion.ts`, `obs-visibility.ts`, `reduced-motion.ts`, `bridge.ts` | Unique IDs, capacity, expiry, injectable clock; shared visibility/motion/resize subscriptions; same-origin preview bridge |
| Options & config | `options.ts`, `editor-*.ts`, `view-presets.ts`, `look-kits.ts`, `colorway.ts`, `overlay-locale.ts` | Validated option manifest, editor state/backup, curated presets |
| Chat | `chat-*.ts`/`.css`, `letter-motion.ts`, `renderers.ts`, `chatbus.ts`, `emoji-service.ts`, `emote-safety.ts`, `grapheme-segmenter.ts` | Safe message DOM, layouts, text motion, Chatbus fragment adaptation |
| Wall | `wall-*.ts`/`.css`, `emote-atlas*.ts`, `trigger-presentation.ts`, `choreography.ts` | Emote wall placement, physics, materials, spectacles, cross-view cues |
| Avatars | `avatar-*.ts`, `portable-character-*.ts` | Bounded canvas avatar world driven by identified viewers |
| Events | `event-*.ts`, `events.ts`, `events.css`, `*-widget.ts`, `pinned-*.ts`, `session-milestones.ts` | Independent alert queue, widgets, templates and overrides |
| Stage | `stage-*.ts`, `portable-stage*.ts` | Stage composition combining existing source runtimes |
| Transport & live | `live*.ts`, `browser-*.ts`, `chatterino-source.ts`, `native-*.ts`, `shared-browser-*.ts`, `shared/live-hub.ts` | Transport-neutral live mixer/core shared by Node relay and browser clients; no Node APIs or provider credentials in shared core |
| Preview & studio | `preview-*.ts`, `hosted-preview.ts`, `inspector-navigation.ts` | Editor previews and composite preview |

`src/shared/`: `live-hub.ts` (live mixer/enrichment), `cosmetics.ts`,
`live-replay.ts`, `broadcast-state.ts`, `twitch-badges.ts`,
`twitch-source-identity.ts`, `twitch-viewer-avatars.ts`.

## Options contract (single source of truth)

`src/options.ts` owns `OverlayOptions`, `OPTION_DEFINITIONS`,
`DEFAULT_OPTIONS`, `normalizeOptions()` and `PRESETS`. UI, presets, links and
renderer settings derive from this contract; new options belong here only when a
real consumer implements them. Option sections are prefixed
`Chat •`, `Wall •`, `Avatars •`, `Events •`.

Derivation flow: `options.ts` → `editor-backup.ts` (persistence, schema v2 with
sparse per-view keys and `migrateBackup`) and `view-presets.ts` /`look-kits.ts`
(curated starting points) → `views.ts` and the view renderers (runtime
application). `views.ts` `refreshAppearance()` applies visual changes in place
without tearing down message DOM or active animation state.

## Core invariants

- Transport-neutral core: Chatbus owns platform/provider normalization; views
  never duplicate chat connection code.
- Untrusted chat text never enters `innerHTML`; only explicitly safe, validated
  image URL schemes in basic renderers.
- No leaked DOM objects, timers, RAF loops, listeners or physics bodies —
  per-entity `dispose()` is the cleanup contract.
- Bounded collections everywhere: scene capacity/expiry and every cache
  (replay, seen IDs, cooldowns, image/avatar/failure caches) have explicit
  eviction limits.
- Shared native subscriptions: `obs-visibility.ts` keeps one visibility
  subscription per document; `reduced-motion.ts` keeps one lazy
  `matchMedia` object and a reference-counted change listener per window —
  never one listener per entity.
- Compositor-only animation; collision writes only outer CSS `translate` and
  yields to Constellation.
- Renderer and clock injection stay supported; test fixtures are explicitly
  labeled preview/synthetic, never fake live connectors.
- Editor/control-room state is not part of the transport contract.

## Timer / RAF ownership

| Module | Owns |
| --- | --- |
| `scene.ts` | Injectable clock for capacity/expiry (no own RAF) |
| `wall-collisions.ts`, `wall-cinematics.ts`, `wall-constellation.ts` | One RAF owner per wall/effect |
| `chat-danmaku.ts` | Single shared lane clock |
| `chat-geometry-batch.ts`, `chat-reflow.ts` | Batched RAF read-phase → write-phase DOM access |
| `letter-motion.ts`, `chat-motion.ts` | Row-owned timers and caret DOM |
| `emote-atlas-renderer.ts`, `widget-countdown.ts` | Single shared timer per renderer/widget |
| `obs-visibility.ts`, `reduced-motion.ts`, `resize-pool.ts` | Shared native listeners/observers (not per-entity) |

New animation work must reuse an existing clock or be entity-owned and disposed
with its entity — never spawn per-message timers or loops.

## Public API seam

`src/index.ts` is the curated public barrel. Consumers import from the package
root; modules not re-exported there are internal and should not be imported
across domains.

## Further reading

- `TECHNICAL.md` — boundaries, self-hosting, integration and distribution
- `docs/index.md` — per-feature documentation index
- `AGENTS.md` — project rules for agents and contributors
