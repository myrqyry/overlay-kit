# View-scoped live delivery

The local `/live` and hosted `/api/live` read-only WebSocket routes accept an
optional comma-separated `topics` parameter. The static browser SharedWorker
uses the same four topic names in its subscribe request. An omitted parameter
or field means all topics (legacy behavior); empty, repeated or unknown topic
names are rejected. Status and WebSocket heartbeat frames are unconditional.

| Topic | Payload |
| --- | --- |
| `chat` | Message rows and ordinary Chatbus message social projections |
| `cosmetics` | Late badge and identity updates |
| `signals` | Other social signals, widget snapshots, audience envelopes |
| `moderation` | Message deletion, user clear and source clear |

Standalone Chat and Studio retain all topics. Wall and Avatars retain chat,
signals and moderation; the initial message's native roles and emote artwork
are unchanged. Standalone Events requests signals and moderation. An Events
source with local pin commands, or a mutable live profile/preview/stage, also
retains chat so enabling local pin commands does not require reconnecting.
Existing stage-owned aggregate subscriptions stay full-stream to support
multiple changing child views on one socket. Native Chatterino and older
relays without topic support are filtered at the consuming client; this does
not save their network traffic.

Filtering is before per-socket serialization/send or SharedWorker port delivery,
including replay and widget hydration. Local and hosted upstream ownership,
credential isolation, moderation, reconnects and backpressure limits are
unchanged. Viewer portrait and user cosmetic lookup admission is gated by the
current union of subscriber demand per relay/worker room. Previously started
jobs can complete; a later Chat subscriber enables enrichment of new messages
without restarting the provider connection. Previously retained messages are
not retroactively enriched. Native badge catalogs, broadcaster portraits, and
emote catalogs still load; the optimization does not disable provider traffic
or promise zero total HTTP requests. No new browser-source setting is required.

## Verification

`pnpm test tests/live-topics.test.ts tests/relay-backpressure.test.ts` exercises
real local and hosted WebSocket fan-out, 1,000 synthetic normalized IRC messages
per room, raid and moderation delivery, late joins, invalid topics, demand and
shared-room lifetime. A separate test verifies portrait and cosmetics lookup
admission with injected loaders. `pnpm build:pages && node tests/manual/shared-browser-widget-smoke.mjs`
exercises the built Chromium SharedWorker with fixture upstream HTTP/socket
boundaries, late widget hydration, pin removal, reconnect invalidation and a
single shared worker. These are scoped transport/lifecycle checks, not native
OBS CEF or live-provider throughput benchmarks.
