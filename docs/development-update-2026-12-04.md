# December 3–4, 2026 development update

This is a development checkpoint, not a version bump, public source release, or production deployment. The package remains v0.1.0. It describes the accumulated work since development commit `d1775fe`, through implementation commit `b28cc4c`. The detailed guides remain the authority for feature semantics and per-feature qualification. New creative effects generally default off; runtime fixes retain compatible settings.

## Highlights

| Area | Changes | Details |
| --- | --- | --- |
| Runtime and relay | Reuse grapheme segmentation, batch mounted chat geometry, shared reactive reduced-motion state, bounded failed Unicode artwork retry cache; negotiated heartbeat and independent outbound backpressure | [Performance](runtime-performance.md), [technical reference](../TECHNICAL.md#relay-websocket-liveness) |
| Chat | Source-scoped ordinary-message sampling with priority bypass; CJK animated wrapping; font weights, spacing, legible font quick picks; localized timestamps | [Pacing](chat-pacing.md), [CJK](cjk-letter-wrapping.md), [Typography](legible-typography.md), [Locale](overlay-localization.md) |
| Emote Wall | Optional camera/HUD exclusion with body placement/rebound and final alpha clip | [Exclusion](wall-exclusion.md) |
| Across views | Independent emote metadata filters; broadcast safe margins; opt-in accessible announcements; status shapes/palette hints; crisp capture projection | [Artwork filter](emote-artwork-filter.md), [Safe areas](broadcast-safe.md), [Accessibility](accessible-announcements.md), [Status cues](colorway-status-cues.md), [Crisp capture](crisp-key.md) |
| Studio | Composite preview with optional local image; named grouped slider undo actions and scoped fixtures | [Composite preview](composite-preview.md), [README](../README.md#preview-without-live-connections) |
| Coordination | Explicit same-room, same-profile choreography group for authorized Wall cues, Chat spotlight, Avatars reactions and Events presentation | [Choreography](choreography.md) |
| Avatars | Expressive poses and emote art; role accessories and viewer tint; six procedural species and Mixed; commands, celebrations, inactivity aging, speech, depth and trusted local mascot adapters | [Avatar guides](index.md#avatars) |
| Alerts | Cascading kind/tier/threshold rules and per-alert dwell; bounded waiting coalescing; nine chime families and local clip API; 25-entry presented history and selective replay; inline quote art; follow suppression and quiet gap; local-only speech | [Event guides](index.md#events) |
| Persistent widgets | Shared countdowns; exact pin artwork evidence; observed session counters; compact and automatic dimming banners | [Countdowns](widget-countdowns.md), [Pin artwork](event-inline-artwork.md), [Milestones](session-milestones.md), [Banner presentation](widget-presentation.md) |

## Compatibility and operations

- Existing URLs remain valid and the four views retain independent settings. The [214-setting reference](options-reference.md) lists raw defaults, URL fields and ranges.
- The Chatbus vendor pin is unchanged. Local and hosted relays preserve the existing normalized contract, with optional bounded quote/pin artwork evidence; the hosted bundle has been regenerated. Browser-direct provider and Chatterino paths retain their own transport lifecycles.
- Studio's composite, sample traffic, playback history and explicit auditions are preview tools, not external OBS scene control. Browser profiles and same-origin choreography depend on the receiving browser partition. Portable exports are snapshots, not live profile synchronization.
- Provider events, artwork and local speech remain capability-dependent. No inferred purchase totals, unknown expiry durations or remote voice fallback. Session counters and alert histories are bounded and nonpersistent. Custom local mascot and audio adapters are host APIs, not Studio importers.
- Runtime changes aim to bound allocations, timers and draw work; the supplied audit was a candidate backlog, not proof of defects. Not every proposal is implemented, and no blanket performance improvement or hardware qualification is claimed.

## Qualification

The implementation checkpoint passed 1,046 Vitest tests in 201 files, TypeScript, dependency notice checks, normal/hosted and Pages/portable builds. Feature-specific Chromium tests used actual source pages, Studio controls, canvas, WebSocket transport or Web Audio where applicable, with controlled inputs. Native speech routing was exercised using a controlled engine: unmodified headless Chromium exposed no local voices. No actual audible synthesis was established.

Earlier isolated software-rendered Linux OBS CEF portable-source checks remain historical evidence for those paths, not qualification of this update. Actual OBS CEF, live-provider authorization/delivery for new features, physical audio output, sustained production load and hardware acceleration remain separate verification work. No new public distribution archive has been qualified in this checkpoint.

## Remaining work

The next candidate is the expressive trigger DSL extension (numeric thresholds, cooldowns, role gates and chime pairing). Existing trigger syntax remains as documented in [overlay triggers](overlay-triggers.md); proposed syntax must not be treated as supported until implemented and verified. Additional audit ideas remain subject to source inspection and prioritization.
