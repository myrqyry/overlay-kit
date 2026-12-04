# Layered avatar ground depth

Avatars → Behavior → Layered ground depth (off by default) adds a narrow visual ground band. Each viewer receives a deterministic normalized depth derived from a separate identity hash. It is independent of message order, species, movement RNG and actor re-admission.

When enabled, the renderer places creatures on a band up to 24 CSS pixels or 35% of the actual sprite size, whichever is smaller. The existing placement constraints reserve room for the band in short sources; sprite size is shared across depths. Ground, contact shadow, name and speech move together. This is a presentation projection, not 3D geometry or a new collision simulation.

The painter draws quiet creatures in ascending depth order, then airborne creatures, then creatures with visible speech or emote thoughts. Within each group, depth and stable identity break ties. Promotion changes paint order rather than physical location. Expiring or deleting a thought restores the ordinary ordering; collisions, movement, capacity, admission and departure policies remain unchanged. Disabling the option restores the original flat ground and painter order. Dense crowds can still overlap; this is not an overlap-free layout solver.

No extra timer, RAF, network request, dependency or persistence. The enabled painter sorts at most the existing bounded actor population per paint.

## Qualification

Four deterministic regressions initially failed, then passed, covering stable identity depth, painter priority and stable ties, short-source containment and independent options. All 34 focused tests and all 1,006 tests in 193 files passed, along with TypeScript and local/hosted/Pages/portable builds. Real Chromium with controlled WebSocket inputs rendered six actual canvas creatures in a 360×200 source. Their label ground coordinates spanned approximately 20.6 CSS pixels. A speaking rear creature was painted last at its unchanged ground position, and deletion restored the initial order. An independent default source retained a common ground plane. The fixture held simulation time fixed to isolate painter ordering from autonomous hops; jump priority was tested at the deterministic sorting level. Studio setting and URL round-trip passed. Native OBS CEF and live providers remain untested.
