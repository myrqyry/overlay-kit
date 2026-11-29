# Recursive trails

In the Emote Wall editor, open **Movement → Interactive field → Recursive
trails**. New emotes fly in from alternating seeded edges, follow winding
paths, spin, and leave recursive copies of their image behind. The effect
replaces ordinary motion or the Constellation field while selected. The
original DOM artwork, entrance/exit and lifetime remain independently owned.

For a snake-like starting point, try travel distance 120px, motion speed
1.3×, trail half-life 1.2s, feedback rotation 8°/s, feedback zoom −8%/s,
trail opacity 70%, density 20 and spin 0.6 turns/s. Tune the distance and
density relative to emote size and canvas dimensions.

| Control | URL key | Range / default |
|---|---|---|
| Trail half-life | wallTrailHalfLife | 0.2–3 s / 1.2 |
| Feedback rotation | wallTrailTwist | −40–40°/s / 8 |
| Feedback zoom | wallTrailZoom | −30–30%/s / −8 |
| Trail opacity | wallTrailOpacity | 0–100% / 70 |
| Trail density | wallTrailDensity | 5–30 stamps/s / 20 |
| Feedback resolution | wallTrailResolution | 25–100% / 50 |
| Emote spin | wallTrailSpin | −2–2 turns/s / 0.6 |

The controls appear only while this field is selected and survive presets,
source links and portable HTML. A sample settings-only URL:

```text
wall.html?wallField=recursion&distance=120&speed=1.3&wallTrailHalfLife=1.2&wallTrailTwist=8&wallTrailZoom=-8
```

## Rendering and limits

This is genuine recursive image feedback: a separate scratch surface draws
the previous displayed history with time-based decay, rotation and zoom,
then stamps the new heads and copies back to the displayed surface. It is
not a DOM screenshot or a texture of the OBS scene. The production backend
is Canvas2D, which can draw already loaded cross-origin images even if the
history becomes origin-tainted. There are no production pixel reads, new
asset fetches, shader CDN, or companion requirement. The original WebGL2
shader probes are separate research, not a selectable production backend.

One shared history pair per enabled Wall has a maximum of 921600 pixels and
1280px per side. The field updates at up to 30Hz, stamps at the chosen rate,
and moves up to 64 initialized heads; additional emotes remain visible at
their usual placement. Up to eight image layers per stamped head are drawn.
Complex FFZ modifiers remain DOM-only. Image-backed emoji may stamp; native
text-only system emoji and non-image custom artwork remain visible as heads
without image trails. Trail stamps use underlying image pixels, not DOM
CSS filters, one-shot transitions or material effects. Animated images may
stamp their static/default frame according to browser canvas behavior; the
original head continues its ordinary DOM animation.

Ordinary motion remains available if the context cannot initialize. Turning
the field off removes both history buffers and restores the selected path.
Natural expiry stops stamping that head; remaining history fades and the
whole canvas clears after a bounded tail lifetime (eight half-lives). A
moderation deletion, user/source removal or explicit clear immediately
clears the shared history, including other old trails, because the flattened
history has no per-user identity. Still-active heads begin new trails.
Hidden documents and reduced motion suspend/reset history; disposal
releases all owned resources. No timer or canvas context is allocated by
the disabled field.

## Verification

- Unit tests for settings validation/round-trip, resolution cap, flight
  bounds, ordinary-path fallback.
- Actual Chromium Wall with three moving heads, visible history, unchanged
  DOM identities, immediate moderation clear, resizes, idle stop and
  cross-origin image stamping. Stress fixture: 70 heads, 64 move, all 70
  remain admitted, zero measured steady-state bounding-rect/offsetWidth
  accesses during the observed interval.
- Built editor/preview and source-link controls. Actual Pages build and
  standalone file:// source through synthetic anonymous IRC socket and
  non-CORS image fixtures, three moving emotes and moderation.
- Isolated Linux OBS 32.2.0 / CEF 127 software rendering with two 320×240
  built Pages Wall sources, moving heads, visible texture history and
  field disable cleanup; no live user OBS profile modified.
- Full automated suite, typecheck, hosted/Pages/portable builds.

Reproduce with:

```sh
pnpm build
node tests/manual/wall-recursion-smoke.mjs
pnpm build:pages
node tests/manual/wall-recursion-pages-smoke.mjs
python3 tests/manual/shared-browser-obs-smoke.py --mode recursion
```

Live provider CDN variations, other platforms/OSs, hardware OBS CEF,
pixel-exact animated/modifier trails and sustained performance at maximum
resolution remain unqualified. The optional effect does not promise
hardware acceleration. For lower-end systems begin with 25–50% resolution
and reduce the emote capacity if necessary.
