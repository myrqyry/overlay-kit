# Waiting alert merge window

In **Events → Triggers → Waiting alert merge window**, set 0 (default, disabled) or up to 5,000 ms. A 2,500 ms window is a useful starting point for busy chat. The setting round-trips through presets, profiles, and OBS source URLs.

The first alert displays immediately. Only consecutive compatible waiting alerts merge, before capacity eviction; an active alert is never interrupted or extended. The window is measured from the first waiting notification, not extended on subsequent arrivals. A group holds at most 32 distinct event IDs. No separate timers, buffering delay, or transport changes are introduced.

| Kind | Summary |
| --- | --- |
| Follow | Number of distinct admitted follow notifications, not a verified unique-follower count. |
| Cheer | Sum of explicitly reported positive Bits from distinct event IDs for the same identifiable actor. Correlated-envelope cheers remain separate. |
| Gift subscription | Notification count and largest explicitly reported gift batch, never an additive gift total. |

Groups remain within the same source platform, room identity, connection, upstream, live/test origin, and normalized tier. Cheers and gift subscriptions also require a matching actor. Anonymous, missing-identity and unkeyed notifications remain separate. Distinct event IDs are not proof of independent gift purchases: an aggregate and its individual notices can overlap. Therefore gift summaries intentionally do not claim a combined number of gifted subscriptions. Chatbus retains authority over provider correlation; exact cross-transport reconciliation is outside this feature.

Admission toggles and minimum filters run before grouping. Priority and capacity behavior are unchanged for the resulting waiting cards. Cheer presentation thresholds use the summed Bits; gift thresholds use the largest known batch. Dwell, progress, replay and chimes remain queue-owned. A custom template can use {notifications} for merged cards; gift summaries intentionally omit {count} so an existing template cannot mislabel the maximum batch as a total. Multiple-viewer follow summaries omit {viewer} and {count}. Missing fields fall back to the built-in text. Quotes are dropped on merged summaries rather than attributing an individual quote to a group.

Changing the window affects future merges, not already formed summaries. Clear/dispose releases grouping state. This is opt-in display aggregation, not an event ledger; it cannot recover alerts already evicted by capacity or infer overlap across providers.

## Verification

The full Studio Chromium fixture exercises the actual inspector, URL, preview queue, skip controls, source isolation, and threshold-dependent dwell. It sends 21 synthetic packets (20 accepted, one duplicate), retaining the active raid and four waiting cards: 11 gift notifications (largest batch 10), 300 Bits from two cheers, five follow notifications, and a subscription milestone. Native OBS CEF and live provider behavior are not tested by this fixture.
