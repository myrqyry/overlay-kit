# Emote Wall materials

The Emote Wall is the same scene regardless of its material pack. Its
Chatbus messages, sprite admission, aspect-ratio-safe sizing, placement,
moderation, capacity, expiry, Constellation field and motion paths remain
unchanged.

## Included treatments

- **Original** (`wallStyle=original`) — unchanged source artwork; the default
  for existing URLs, saved presets and consumers.
- **Cut Paper** (`wallStyle=cut-paper`) — warm die-cut cardstock with fine
  paper texture, a silhouette-following cream edge and directional layered
  shadows. One alpha-aware filter operates on the combined artwork; no
  rectangular cards or enclosing circles.
- **Ink Wash** (`wallStyle=ink-wash`) — uneven watercolor-like pigment
  density, fine paper grain and subtle irregular edge bleed. One bounded SVG
  filter per material host; the original drawing remains recognizable.
- **Boiling Ink** (`wallStyle=boiling-ink`) — four bounded hand-drawn
  displacement poses with visibility-aware motion and a reduced-motion fallback.
- **Holo Foil** (`wallStyle=holo-foil`) — structured spectral diffraction
  bands and reflective sheen, masked to the combined artwork silhouette.
  Highlights are attenuated over darker source pixels. A local SVG gradient
  and fixed filter primitives provide a static iridescent appearance, not
  a physically simulated reflective surface.

The three static treatments share a scoped SVG resource lifecycle with the
Events material renderer, where filters affect decorative backings only.
Each resource is removed on style switch or disposal. No new animation loop,
network request, or per-emote filter definition is required.

Change **Emote Wall → Wall material**, or use source URLs
`/wall.html?wallStyle=cut-paper` or `?wallStyle=ink-wash`. The styles can be
combined with Orbit, Flutter, Constellation, Assemble, Shatter, spawn region and
existing settings. Direct Chat OBS URLs omit this wall-only property.
Existing `/wall.html` URLs retain the Original appearance.

## Composable aesthetic choices

These are **separate** controls, not locked themes:

| Axis | Choices | URL option |
|---|---|---|
| Material | Original, Cut Paper, Ink Wash, Boiling Ink, Holo Foil | `wallStyle` |
| Color treatment | Original, Soft / faded, Vivid, Monochrome, Warm pigment | `wallColor` |
| Edge finish | None, Soft halo, Embossed relief | `wallFinish` |

Mix freely in **Emote Wall → Wall • Artwork**. For example,
`wall.html?wallStyle=cut-paper&wallColor=vivid&wallFinish=halo`
is different from
`wall.html?wallStyle=ink-wash&wallColor=soft&wallFinish=relief`.
Neither combination changes your chosen motion path or spawn region.
Existing source URLs remain unchanged and render as they did previously.

Options are defined in `src/wall-aesthetics.ts` and their settings/URL
contract in `src/options.ts`. Presentation is composed from independent CSS
filter variables in `src/wall-style-packs.css`; it applies to the joined
emote artwork at its intrinsic alpha rather than a square background card.
The mount helper `applyWallAesthetics` is independent of material-pack
mount/dispose and cleans up only its own data attributes.

This first collection deliberately covers material, color and edge treatments;
the existing Motion, Placement and Scene controls remain separate axes.
Color grading can alter recognizable source colors by choice, but Original
color preserves the original assets. No material/treatment/finish is imposed
on old presets. Strong combinations (e.g. Cut Paper + Halo) may require more
GPU filter passes for very large walls; keep the conservative default when
performance or visual fidelity is more important. Performance in real OBS
CEF remains unverified.

## Extension boundary

`src/wall-style-packs.ts` exposes `WallStylePack`, `listWallStylePacks`,
`registerWallStylePack`, `getWallStylePack`, and `applyWallStylePack`.
Both Chat and Wall use the common `src/style-pack-registry.ts` lifecycle
contract: a unique local id, label/description, optional `mount(root)` and a
cleanup function. A trusted host can register its own material, provide
scoped CSS and pass `wallStyle` to `createEmoteWall` or
`wall.configure({wallStyle: 'my-style'})`. Registration is local code
only, not arbitrary third-party JavaScript from a website.

The built-in CSS is exported via
`@myrqyry/overlay-kit/wall-style-packs.css`, automatically imported by
the editor/browser source. Style packs affect emote art only and do not
replace the artist's source files or artwork layers. They never take over
the animation or moderation lifecycle.

The shared registry validates IDs, rejects duplicates, falls back to the
default on unknown ids, and ensures cleanup only runs once. SVG filter ids
are unique per instance. Avoid adding per-sprite listeners, global
transforms that collide with animation, or continuous canvas loops.

## Verification boundaries

Unit tests cover independent source URL serialization, scene-preserving
switching, custom registration and idempotent disposal, multi-instance
filter isolation, moderation and original default. Chromium checks applied filter CSS, that source images load and preserve their dimensions, and that the editor produces the correct wall-specific URL. The material gallery (`node tests/manual/emote-material-gallery.mjs`) renders the actual wall artwork, including a layered accessory, on dark and light backgrounds for visual inspection; the Event material gallery checks the shared decorative backing without filtering text. Native OBS CEF and
high-volume GPU-filter performance need separate real-host testing.
