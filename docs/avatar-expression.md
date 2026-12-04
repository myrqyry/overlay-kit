# Expressive avatars and emote thought artwork

Avatars → Behavior has two independent opt-in controls, both disabled by default to preserve existing scenes.

**Expressive movement** uses the simulation's facing direction to mirror only the creature body. Walking and greeting alternate shoe strides, idle avatars blink with deterministic viewer-specific timing, and resting avatars close their eyes. The name, sleep glyph and thought bubble stay upright. The same world, canvas and single RAF loop are used.

**Emote thought artwork** displays the base emote graphic inside a thought bubble. The world retains a validated HTTP(S) artwork URL and its existing message identity for the current thought. A per-scene LRU retains at most 96 image elements, including pending and failed loads, so repeated frames do not continually request the same asset. Images retain their aspect ratio; narrow or short canvases reserve extra headroom. Loading, unavailable, or invalid artwork falls back to the existing text code. Zero-width overlay layers and FFZ effects are not composited here; animated image playback is not guaranteed by canvas.

Artwork uses the same URL policy as the chat renderer and existing avatar content filters run before world admission. The runtime does not inspect pixels or change CORS settings. Cache entries are released on eviction, scene clear, disable, empty world, and disposal. This is an image-reference count bound, not a byte-size or decoded-memory guarantee. Removing a message clears the thought and its URL, and its deduplication tombstone prevents a late duplicate from restoring it. User and source removals retain their existing semantics.

Both controls round-trip through avatar presets and URLs, can be changed live in Studio, and leave other sources unchanged.

## Verification

Six focused tests cover pose phases, safe thought retention and removal, LRU behavior, canvas transform isolation, URL scope, and short-source containment. The full suite (909 tests in 173 files), TypeScript, hosted/local/Pages/portable builds, and the real Chromium Studio smoke passed. The browser fixture uses local SVG art and confirms actual canvas drawing, negative body transforms, positive text and artwork transforms, aspect preservation, unsafe URL text fallback, live disable, moderation and preview/source isolation. It brings the preview into view and synchronizes with the settings packet to avoid throttled or stale-frame assertions. Live provider artwork and native OBS CEF have not been tested.
