# Overlay Kit — technical reference

Start with [README](README.md) for installation, provider setup and browser-source URLs. The [documentation index](docs/index.md) covers individual controls, integrations and compatibility.

## Architecture

| Boundary | Responsibility |
| --- | --- |
| Chatbus | Pinned normalized read-only chat, emote, badge, moderation and social-event transport. |
| Local relay | Shares provider connections with independent source clients and supplies bounded recent state. |
| Chat and Emote Wall | Shared scene admission and expiration; view-specific rendering and placement. |
| Avatars | Bounded canvas world driven by identified viewers. |
| Events | Independent alert queue, local sound, persistent engagement widgets and optional speech. |
| Studio | Source settings, presets, independent previews and stage composition. |
| Choreography | Scoped presentation cues across matching sources; no additional provider transport. |

The normal browser sources are Wall, Chat, Avatars and Events. The local server also offers an opt-in [Now playing source](docs/now-playing.md). Stage output combines existing source runtimes; see [stage composition](docs/stage-source.md) and [portable HTML](docs/portable-html.md).

## Development and self-hosting

Requires Node 24 and pnpm. From the repository root:

    pnpm install --frozen-lockfile
    pnpm dev
    pnpm test
    pnpm typecheck
    pnpm build

The local development host defaults to http://127.0.0.1:5173/; the built local host (`pnpm live`) defaults to http://127.0.0.1:5219/. Raw Vite preview without the relay is available with `pnpm dev:vite`. Use `pnpm build:pages` for the browser-only output. See the README for supported provider and credential configurations.

Use these maintenance commands from the repository root:

| Command | Purpose |
| --- | --- |
| `pnpm licenses:check` | Check the committed third-party notices against installed dependencies. |
| `pnpm licenses:generate` | Regenerate the third-party notices. |
| `pnpm fonts:update` | Refresh the bundled Google Fonts family-name index; does not download font binaries. |
| `pnpm art:install "/path/to/png-folder"` | Install eligible local [Kick badge artwork](docs/kick-badges.md) for your own build. |
| `pnpm release:source /absolute/path/overlay-kit-source.zip` | Export committed public source without Git history; see [distribution](docs/release-readiness.md). |

The canonical option manifest in `src/options.ts` governs validation, defaults, editor applicability and source URL serialization. See [settings reference](docs/options-reference.md). The bundled Chatbus snapshot is pinned in `vendor/chatbus/UPSTREAM_COMMIT`; no sibling checkout is needed.

## Integration boundaries

- Use the existing normalized Chatbus contract; do not send provider credentials or raw payloads to browser sources.
- Source-scoped moderation removes matching content without affecting unrelated rooms. A bounded one-second [presentation buffer](docs/overlay-triggers.md#live-moderation) holds trusted live message effects, not chat rows or moderation packets. Replay is bounded and does not run live-only celebration rules.
- The loopback relay exposes read-only WebSocket delivery, with optional [topic selection](docs/live-topics.md); provider capabilities vary with the connection method.
- [Local actions](docs/local-actions.md), [scene-aware profiles](docs/obs-scenes.md), [native chat pairing](docs/native-public-chat.md) and [browser source profiles](docs/browser-source-profiles.md) are separate optional integrations. Keep paired links and credentials private.
- [Artwork filtering](docs/emote-artwork-filter.md), [style packs](docs/style-packs.md), [wall materials](docs/wall-materials.md) and [motion](docs/motion.md) are presentation concerns. [Trigger rules](docs/overlay-triggers.md) are bounded, opt-in actions, not arbitrary scripts.
- [Blitz Native Chat](docs/native-chat-source.md) is an experimental Linux OBS source, not the normal browser renderer or a production feature-parity replacement.

Use [runtime diagnostics](docs/runtime-diagnostics.md) and [OBS visibility behavior](docs/obs-visibility.md) when diagnosing browser-source performance. The normal browser renderer is the supported configuration path; performance depends on settings, host and input rate.

## Distribution

See [source distribution](docs/release-readiness.md), [LICENSE](LICENSE), [NOTICE](NOTICE) and [third-party notices](THIRD_PARTY_NOTICES.txt).
