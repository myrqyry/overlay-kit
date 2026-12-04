# Session milestone counters

Enable **Events → Presentation → Session milestone counters** (default off). The persistent card follows the shared widget material, Colorway, entrance and engagement placement settings; numeric formatting follows the event locale.

The five metrics describe observed events since enabled:

- Sub notices: eligible subscription notifications, including resubs, excluding explicit gifts, recipient and end notices. Not a unique subscriber or paid-renewal count.
- Reported gifts: sum of explicit positive integer gift quantities, never a guessed quantity for a gift notice.
- Bits: explicit positive integer Twitch cheer measurements, not donations or converted currency.
- Raids: eligible observed raid notifications.
- Reported raid viewers: sum of explicit positive integer raid viewer measurements; unknown counts contribute no viewers.

Only valid Chatbus v1 signals with explicit live origin, known platform, bounded nonempty channel name and event ID and a valid occurrence timestamp count. The stable deduplication key is platform, channel name (case insensitive except YouTube), and event ID, independent of connection ID and upstream name. Correlated batches and Streamlabs events are excluded conservatively; distinct IDs for semantically overlapping provider events cannot be proven identical. Gift quantities absent from normalized evidence (including some YouTube gift notices) are omitted. These are observed notification totals, not audited provider statistics.

A maximum of 8,192 admitted event identities are retained. The next eligible unseen event beyond that limit freezes totals and displays a tracking-limit notice rather than evicting identities and risking recounts. Unsafe integer overflow also freezes totals. Disabling the widget resets it. The ordinary source retains observations across widget snapshot refreshes, transport reconnects and source membership changes within the same document session. Reloading resets the ledger. No persistence, additional network traffic or periodic timer.

Studio fixture events accumulate only in a separate synthetic preview ledger. Live content transition discards preview counts; returning to preview mode resets the ledger. The ordinary source never admits synthetic events. Alert playback, thresholds, coalescing and history remain independent of counting.

## Qualification

Five new regression tests cover measurements, duplicate and replay rejection, conservative exclusions, bounded deduplication and freeze, reset, preview isolation and URL scope. Twenty-one focused tests and all 1,034 tests across 198 files passed, along with TypeScript and local/hosted/Pages/portable builds. The real Chromium Events source test received controlled WebSocket signals, rendered exact observed totals including below-threshold Bits, rejected duplicate/replay/test packets, preserved counts across widget snapshots, retained the same card, applied Phosphor material and isolated Studio fixture totals. Native OBS CEF and actual provider delivery remain untested.
