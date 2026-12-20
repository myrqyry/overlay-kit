# Look Kits

Open **Composite → Look Kits…**. Choose a curated look or capture the
current appearance as a named custom kit. The dialog shows a visual gallery of built-in kits, plus four layer summaries with palette swatches, material/typeface and movement. Select a gallery tile (or use the existing menu), then preview or apply it. Each layer summary also has an Apply button for just that layer.
Applying a kit commits the selected look across all four overlays,
including currently disabled layers. Save captures the committed look,
not an uncommitted inspector draft. Names are unique within the custom
library; up to 32 custom kits can be saved. Delete removes only the
saved kit, not the current appearance.

The starting looks are Paper Garden (warm Colorway, cut-paper wall and
gentle movement), Afterglow Terminal (Carbonfox, holo-foil wall and
monospace chat), and Daydream (lavender, ink-wash wall and calm motion).
Chat uses its existing Classic renderer with palette, typography and
motion controls: previously retired Paper and Phosphor chat styles
remain retired. Events retain their existing supported material choices.

## Expanded curated collection

Ink & Washi, Velvet Studio, Typewriter Press, Amphibian Arcade, Vaporwave Cinema and Crisp Broadcaster offer six additional coordinated looks. The original ten choices remain available in their original order.

## Printmaking frames

Choose a local printmaking **Theme frame** independently in Chat or Events:

| Frame | Material and finish |
| --- | --- |
| Risograph (`risograph`) | Two offset halftone plates, warm stock and misregistered colored edges. |
| Linocut (`linocut`) | Diagonal carved relief marks, contrasting stock and heavy inset ink rims. |
| Cyanotype (`cyanotype`) | Fine and coarse blueprint grids, deep blue exposure and pale rules. |
| Photocopied zine (`xerox`) | Toner flecks, scan streaks and irregular dark edges. |
| Paper collage (`collage`) | Layered paper seams, warm stock and contrasting cut-paper edge accents. |

These are material frames, not coordinated Look Kits or event-specific
compositions. They use the existing renderer, local CSS repeat tiles and
frame selection, without texture downloads, animated filters or per-row
animation resources. The Chat tiles and borders fade with the existing
background opacity; zero leaves no material ink or stock visible. User-color
and name-paint backgrounds and crisp-key retain precedence. Username paints
remain unchanged, so readability of arbitrary provider colors still depends
on the selected material and identity settings. Text/emote content and
message lifetime are not recreated when switching frames.

Events applies the selected frame to Soft alerts and Soft widgets; Editorial
Print and other dedicated event appearances retain precedence. The frame
IDs travel in the existing `chatFrame` and `eventFrame` options, including
saved settings and source URLs.

## Retro broadcast collection

Five additional coordinated looks combine local CSS framing with the
existing palette, font, animation, avatar and wall options:

| Look | Visual family |
| --- | --- |
| Memory Card | PS1-era RPG panels, inspired by [PSone.css](https://micah5.github.io/PSone.css/) |
| Pixel Quest | 8-bit game interfaces, inspired by [NES.css](https://nostalgic-css.github.io/NES.css/) |
| Classic Desktop | Beveled 1990s desktop controls, inspired by [98.css](https://jdan.github.io/98.css/) |
| Glass Horizon | Blue glass-like gradients and highlights, inspired by [7.css](https://khang-nd.github.io/7.css/) |
| Neon Interface | Angular-tech palette and luminous rails, inspired by [Augmented UI](https://augmented-ui.com/) |

These are original Overlay Kit CSS interpretations, not vendored copies
of those projects, their fonts, logos, artwork or JavaScript. No external
framework requests are required. The gallery tiles are static CSS samples;
Preview look opens the existing animated, isolated rehearsal stage.

Chat and Events each expose an independent Theme frame option. Chat's
frame decorates theme-colored cards and scales the rim and inset shadows
with the existing background opacity. Custom user-color/paint fills and
crisp-key keep their normal rendering. The frame colors are not treated
as a measured uniform background for username contrast. Event framing
applies to Soft alerts and Soft persistent widgets, including their
progress bars; other materials and crisp-key retain precedence. Explicit
alert accent choices retain their own heading treatment. Wall and Avatars
use the existing materials, colors, motion and creature settings; the
frame does not replace either renderer.

The new keys are captured in Look Kits, survive source URL round-trips
and default to Original when loading a saved kit created before these
keys existed. Apply a single layer or the whole coordinated look using
the same grouped history. Audio, stage geometry, live source selection,
admission and choreography remain untouched. Now Playing and custom
third-party stylesheet imports are not part of this collection.

The browser regression opens all five real stage auditions, checks
distinct computed Chat and Events gradients, confirms audition does not
change committed source links, exercises layer-only/full apply and undo,
and verifies transparent Chat, crisp-key and non-Soft event material
precedence. Native OBS CEF and the complete range of persistent widget
types have not been independently exercised for these new frames.

```sh
pnpm build
pnpm exec tsx tests/manual/broadcast-look-gallery-smoke.mts
```

Kits capture only explicitly allowlisted visual settings, including
resolved per-overlay palette values, typography, material, motion,
sizes and edge treatments. A captured inherited palette becomes a
concrete overlay palette; the control-room theme is not changed.
Stage geometry, membership, channel selection, moderation/admission,
capacity, alert behavior, cue groups/rules, sound and speech are not
included. Crisp-key settings and per-event overrides retain precedence.
Appearance and behavior are not perfectly separable: the chosen avatar
activity changes movement behavior, and size changes can affect fit.

Applying a kit refreshes current solo links, previews, attached source
profiles and the attached live stage. Previously exported static URLs
and portable files are unchanged. The dialog provides a noncommitting rendered preview and coordinated
look undo/redo (see below). Save a custom look to keep a reusable
visual identity across sessions. Full settings backups include the custom
library; backups without a Look Kits field leave the existing library
untouched.

The built Chromium integration test verifies saved-library backup
restore and legacy preservation, a curated look applied to a running
stage, retained chat row identity and geometry, original font
restoration, independent static sources and deletion of saved kits.
The native OBS regression verifies the existing stage path; it does not
exercise the new dialog itself.

## Audition and history

Select a kit and choose **Preview look**. A disposable rehearsal stage
renders the currently enabled layers at their reference canvas dimensions,
scaled to fit the dialog. Synthetic sample chat and a raid demonstrate
the selected appearance, including any applicable event overrides. Cue
rules, groups and chorus are suppressed only in this preview copy to
avoid replacing the baseline look. It remains silent and disconnected
from live transport; the normal rehearsal mode is available for testing
actual coordinated reactions. Replay sample recreates the preview and
resets its sample history. Changing the selection or closing the dialog
disposes the preview; it never writes to storage, profile or stage sync.

**Undo last look** and **Redo look** navigate the original per-layer
history entries as one group. All affected layer history positions must
match before any are changed; otherwise the dialog identifies the
blocking layers. Ordinary per-overlay undo/redo remains available.
Undo a later individual edit first if necessary. History is session-local,
bounded and cleared by full settings import. Stage geometry history stays
independent. These actions commit via the usual profile and stage sync
path, so they affect attached live output.

Chromium integration verifies actual sample rendering, zero child
WebSocket constructions, no cue participation, unchanged live output
and solo links during audition, selection/close disposal, and coordinated
apply/undo/redo with a retained live chat row. The native OBS check is a
regression of the normal runtime, not a native dialog test.

## Look-change motion

Choose Cut, Soft reveal or Staggered reveal before applying a Look Kit
(or using the grouped look undo/redo). Cut is the default; the selection
is remembered locally. Reveal duration is bounded to 200–1200 ms.
Soft reveal starts together; staggered reveal offsets each layer by
10% of the chosen duration according to the stage's stacking order,
with each layer animating for 70% of the total.

A reveal applies the new appearance immediately and animates its
opacity from 45% to 100%. It does not keep a second copy of the old
scene, and is not a crossfade. It uses the browser animation API on
the existing layer documents. Normal settings updates supersede any
current reveal. Crisp-key Chat and Events and reduced-motion users
always receive an immediate cut. Newly mounted layers and initial
live-stage snapshots do not replay the animation.

The Studio preview and already-mounted layers of an attached live
stage receive the motion request with the appearance update. Normal
solo URLs, static exports and portable files carry only the committed
appearance; the animation is not replayed on opening them. Ordinary
solo live profiles still update without coordinated stage motion.
Motion is best-effort across browser documents, not frame-locked.
No GPU or native OBS transition performance claim is made.

The Chromium stage smoke observes actual browser animations across
all four layers, verifies stagger timing, completion, retained content
and stage geometry. Unit tests verify validation, cancellation,
crisp-key and reduced-motion bypass.


## On-demand upstream CSS

The **Theme frame** menus in Chat and Events also offer **PSone.css · on demand**
and **98.css · on demand**. Choose either independently or use its complete
Look Kit in the gallery. These are separate from the locally authored
Memory Card and Classic Desktop looks, which remain available offline.

Only the selected library is requested, directly by the source or preview
browser. There is no server-side request, proxy, dependency installation, or
backend service requirement. Gallery thumbnails use the local fallback
appearance until an actual source or audition selects the upstream provider.

The browser fetches a fixed HTTPS commit URL with no credentials or referrer,
limits the response to 64 KiB, verifies SHA-256, and parses declarations using
a detached CSSOM stylesheet that is never attached to the document.
The adapters extract selected panel colors, gradients, border, radius,
shadow and progress styling; 98.css custom properties are resolved from
its root declarations. The original values become scoped Overlay Kit frame
tokens. Chat adapts the decoration to existing background opacity;
native Events and persistent widget progress bars retain their renderer
geometry. Fonts, remote artwork, icon data, global selectors, keyframes
and layout declarations are deliberately not imported.

A successful download is cached in browser localStorage by library and
content digest. It is checked again before reuse. Browser-origin/profile
storage is independent; an OBS browser source on a different origin or
profile may need its own first download. If storage is unavailable the
active document still renders the downloaded theme. If network, integrity,
CSS parsing or secure-context support fails, the corresponding local
Memory Card / Classic Desktop frame stays active. Reload or reselect
to retry. No arbitrary stylesheet URLs are accepted in this first version.

Source revisions, license and notices:
[PSone.css](https://github.com/micah5/PSone.css/tree/c0c302577c2e8d3bbfb82c65d5ba34c4f03b58fc),
[98.css](https://github.com/jdan/98.css/tree/b1d7a907371bbe523d6f64e3af97f714fdbd6d6a).
Both are MIT. Full texts are in `public/css-provider-licenses.txt` and
embedded in portable exports. No upstream stylesheet bodies are bundled.

```sh
pnpm build
pnpm exec tsx tests/manual/external-theme-smoke.mts
```

This manual regression uses the real pinned upstream URLs in Chromium
with a local static preview (no live host), then blocks the upstream
network and confirms verified cache playback and integrity fallback.
Native OBS and actual hosted deployment remain separately unqualified.

## Theme frame IDs

Set `chatFrame` for Chat or `eventFrame` for Events. Both default to `original`.
Built-in frame IDs are `original`, `psone`, `pixel`, `desktop`, `aero`, `hud`,
`risograph`, `linocut`, `cyanotype`, `xerox` and `collage`. The on-demand
choices are `psone-css` and `98-css`; their local fallbacks are `psone`
and `desktop`, respectively.
