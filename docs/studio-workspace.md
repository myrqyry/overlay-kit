# Studio workspace

The four overlay tabs remain in the main chrome. They select the
overlay being edited; their existing hover/focus actions still enable,
copy or download the independent source. Live channel selection stays
above the inspector, independent of the selected inspector tool.

The inspector has three tools:

- **Design:** searchable settings for the selected overlay.
- **Test:** synthetic messages, event playback and alert history,
  traffic simulator and preview cosmetic cache. These do not send
  traffic to live sources.
- **Output:** copy the selected source URL, download its local HTML,
  and manage its existing live source profile when available.
  Open stage workspace enters Composite mode.

The inspector tabs support Left/Right, Home and End and keep their
panel elements mounted. Switching tools does not reset renderer
documents, input values, active simulations, alert playback or profile
attachments. The inspector content scrolls independently; channel
controls, tool navigation and the latest operation status remain
accessible. On narrow screens the existing Settings and Preview
buttons switch between inspector and canvas.

The canvas toolbar separates View (history and Composite), Create
(Arrange, Look Kits and Choreography in Composite), and Output
(live stage sync, HTML download, stage URL copy). A second band
contains canvas size, backdrop, local backdrop image and scale.
Stage geometry remains in the arrangement tools. Both solo and
stage export still use their existing implementation, transport
selection and explicit native pairing policy.

The built Chromium workspace smoke tests actual tool navigation,
keyboard focus, synthetic chat, clipboard copy, HTML download, stage
entry, retained controls and renderer identity, and responsive canvas
geometry at 1440, 1024 and 390 px. Existing manual workflows have been
updated to select the corresponding inspector tool before using its
controls. This is a workspace organization change, not a renderer
rewrite or a new output protocol.

## Remembered sections

The browser remembers which settings groups and visual rule builders you open or close. This also applies to Source profiles, Event history, the Traffic simulator and the advanced choreography controls. Searching the Design inspector temporarily opens matching settings groups; clearing the search restores their preferred state. These preferences belong to the current browser and site. They do not travel with presets, source URLs or HTML downloads.

## Wall motion variations

In Design, open **Wall → Movement → Tune and compare motion**. Keep the existing Wall preview enabled. Switch between variations A and B, duplicate the selected variation up to eight total, or reset a draft. The panel uses the same motion definitions as the inspector and renders in the same Wall preview. **Test emote** sends a synthetic sample only to the Wall preview without broadcasting. Apply tuning records a single ordinary Wall edit; Discard leaves the committed settings and source link alone. To keep a variation, apply it and save an ordinary Wall preset. See [motion controls](motion.md#tune-and-compare-wall-motion).

## Stage layer stack

Composite mode exposes a layer list in the inspector, ordered from front
(top) to back (bottom). Select an included layer by its name to enter
Arrange with that layer selected. The eye control includes or excludes
that layer using the existing preview switch, including the membership
of an attached live stage. Excluded layers remain in the list, and can
still be edited via their gear control. A gear opens Design for that
layer, leaving Arrange mode so history targets appearance edits.
The up/down controls move included layers through the stacking order;
these edits use the existing stage history and sync path. The original
Arrange dropdown and toolbar controls remain available. No extra
renderer, source connection or separate layer-visibility state is added.
On a narrow screen, open Settings to access the layer list; selecting a
layer returns to its canvas arrangement controls.

### Drag sorting, arrangement locks and canvas picking

Drag a layer's grip above or below another included layer to reorder it.
The insertion marker shows a legal destination. The entire drop is one
stage history entry; up/down controls remain the keyboard and touch
alternative. Disabled layer slots are preserved. A locked included layer
cannot be moved or crossed by another layer during direct reordering.

The lock button protects a layer's direct position, size, fill-stage
and reorder controls; it does not disable visibility or Design editing.
Locks are local editor preferences, shared between canvas formats, not
part of a saved composition, exported source, or live transport. Explicit
whole-stage history navigation, format changes, composition loads and
backup imports can still replace geometry. Unlock before directly moving
or resizing a protected layer.

In Arrange mode, click the canvas to select the frontmost included,
unlocked layer whose bounding rectangle contains the pointer. Alt-click
cycles the overlapping candidates from front to back. This deliberately
uses geometry rather than rendered-pixel opacity; the layer list is the
precise selection alternative. Locked layers remain selectable from the
list but are click-through on the canvas. Selection occurs on pointer
press, not the release of a transform gesture, so Escape cancellation
cannot accidentally select another layer.

### Precision layout

In Arrange, **Units** switches the geometry fields between percentages
and reference-canvas pixels (1280 × 720 landscape or 720 × 1280
portrait). It changes the editor display, not the stored geometry or
export format. Pixel edits preserve the other normalized coordinates;
out-of-bounds pixel edits are rejected. The existing minimum layer size
of 1% still applies. Pixel values are reference coordinates, not actual
screen or arbitrary OBS output resolution.

**Align & space…** aligns the selected unlocked layer to the canvas
or an included peer (including a locked reference) at its left/right,
vertical edges or horizontal/vertical center. Alignment preserves the
layer size and is unavailable if the result would leave the canvas.
Choose at least three included unlocked layers to distribute equal
edge-to-edge gaps horizontally or vertically. The outermost layers by
position remain fixed, and insufficient space disables the operation.
Other layers and stacking order are unchanged. Every alignment or
spacing action is a single stage-history edit and synchronizes with an
attached live stage; there is no extra source or protocol. The dialog
applies each action immediately. Distribution selection is explicit,
not a persistent multi-select mode on the canvas.

### Starting layouts

**Arrange → Compositions… → Starting layouts** offers Game night,
Conversation, Quiet corners, Lower third, Title-safe broadcast, Danmaku cinema, Left rail · Cam right, Vertical social safe and Talk show desk. Each includes independently
authored landscape and portrait geometry. The small diagrams show actual
normalized layer bounds and indicate disabled layers with dashed outlines;
they are inert previews, not new renderers or live connections.
Applying a template replaces only the current format by default; select
Replace both canvas formats to replace both. The active format remains
unchanged. As with explicit composition loads, geometry and stacking may
replace locked layer positions. Enabled layers, appearance, channels and
choreography remain unchanged. Each application is one stage-history edit
and synchronizes to an attached live stage. Save the result under a custom
name using the existing composition library. Built-in templates do not
occupy custom slots or appear in settings backups.

### Safe areas and reserved regions

Open **Arrange → Safe areas…** to show a 5% or 10% canvas inset,
and create up to eight named reserved rectangles for the active format
(e.g. facecam, gameplay HUD or subtitles). Positions and sizes use
normalized percentages. Choose a saved region to edit or delete it.
Invalid coordinates are rejected. Landscape and portrait guide settings
are independent and persist locally after reload.

Guides appear only while arranging. The status line shows the selected
layer's overlap warnings and a count of other affected layers; its
hover text lists all affected layers and regions. Touching edges alone
are not overlaps. Warnings use rectangular layer bounds, not pixel
opacity or content detection, so a transparent layer may legitimately
intersect a reservation. No automatic relocation, cropping or snapping
is performed. Guides never intercept pointer interaction, change stage
history or synchronization, or enter live/portable exports, custom
compositions or settings backups. The 5% and 10% insets are generic
visual aids, not platform-certified safe areas.

### Find space

Choose **Arrange → Find space…** for the selected included, unlocked
layer. A local deterministic search finds the nearest position in
reference-canvas pixels that fits inside the safe margin and avoids
all reserved rectangles. Check Also avoid other included layer bounds
to treat every other visible layer (including locked ones) as an
obstacle. This is optional because transparent overlay bounds commonly
overlap. The dialog displays the current and suggested rectangles,
without changing the stage until Apply position is chosen. Layer size,
stacking, membership and other layers remain unchanged. If the current
position is clear or no legal placement fits, Apply is disabled.
The accepted position is one stage-history edit and follows existing
live sync. No model, network request, content detection or automatic
resizing is involved.

### Compact tools and responsive arrangement

On displays up to 900px wide, **Canvas & export…** reveals the
secondary viewport controls, live-layout publishing and stage HTML
download. The main creative actions and stage URL copy remain visible.
On wider displays all controls remain exposed. The disclosure changes
only the editor layout, not output capabilities or settings.

Pointer movement updates the selected layer's draft geometry, numeric
fields and guide warnings without touching the layer stack or history
controls. Preview dimensions are recalculated only when a draft's
width or height changes. The final gesture still commits through the
normal stage history and live synchronization path.

A controlled Chromium audit measured 920 layer-stack DOM mutations
before versus zero after a 20-step move; at 800 × 600 the main toolbar
height fell from 155px to 65px with compact tools closed. These are
browser DOM/layout measurements, not FPS or GPU benchmarks.

### Fast local stage output

With a detected local relay at 127.0.0.1, Studio exposes **Copy fast
URL** alongside the ordinary stage export (under Canvas & export…
on narrow windows). Live layout… also offers **Copy fast live URL**
after the current target is published. Paste either into the OBS
browser source using the same canvas dimensions as the standard URL.
The fast link uses the shared-document compositor, preserving the
snapshot fragment and any named live layout query. No additional
connection or configuration toggle is necessary.

In local relay mode, fast output uses the relay's current source set. Explicit
per-layer source/provider options, live-off layers, debug/shared-chat
options, native pairing and rehearsal are excluded, including disabled
layers in a live-layout snapshot that may later become enabled.
The browser-direct path is described below.
The ordinary Copy Stage URL, Copy live stage URL and Download Stage
HTML actions retain their existing behavior. If you encounter a
compatibility issue, copy the corresponding standard link and replace
only the URL in OBS. Native chime PCM and disposal are qualified; final mixer output,
local speech and alternate transport/export modes remain separate
compatibility gates. Existing browser-source URLs never change
automatically.

### Browser-direct fast output

The static Pages build also offers Copy fast URL when all selected
layers use the same explicit Twitch/Kick room set and provider
preference. The stage owns one preferred source session per room,
including the existing account/credential watcher and provider
discovery policy. It does not enable additional chat-history replay.
Layer removal and page disposal release subscriptions. The local
named-layout fast path is unchanged.

Mixed room selections, YouTube/TikTok, explicit native pairing or
native-only provider selection, live-off layers, debug/history/shared
transport overrides and browser-direct named live layouts still
require the standard output. Ordinary standalone and portable
exports are unchanged. Auto provider selection retains the existing
discovery/fallback policy; direct Twitch sockets are qualified with
a controlled fixture, not live provider traffic. Kick, authenticated,
shared-worker and discovered-native combinations on the flat stage
still need dedicated runtime qualification.

### Fast portable HTML

**Download fast HTML** exports the selected stage as one shared-document
runtime with embedded CSS, licensing and snapshot data. Select the file
in OBS Browser Source → Local File at the stage's reference dimensions.
It does not require the Studio or Overlay Kit relay to remain running.
As with standard portable HTML, Twitch/Kick live input and external
artwork still require the corresponding network connection. Explicit
Chatterino grants use the existing scoped local SSE connection; keep
paired files private. A stage with no selected rooms remains empty and
does not choose a default room. YouTube/TikTok are not supported by
portable HTML. The standard Download Stage HTML and solo HTML exports
remain available, and existing files are not modified.
