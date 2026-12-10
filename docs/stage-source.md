# Unified stage snapshot

Use **Copy Stage URL** in the Studio canvas toolbar to combine the enabled
Wall, Avatars, Chat and Events into one OBS Browser Source URL. Disabled
preview layers are omitted. The copy operation uses each layer's current
committed appearance and source selection, not its temporary preview state.
Set the Browser Source dimensions in OBS (for example 1920 × 1080).
The default stage stacks full-frame layers in the same order as Composite.

## Arrange layers

Open **Composite → Arrange** to select an enabled layer, move it with its
label, resize it from the bottom-right handle, or enter X, Y, width and
height as percentages of the shared stage. Arrow keys on either handle
make one-percentage-point adjustments (Shift: five); Escape cancels an
active drag. Back and Front move the selected layer by one position among
enabled layers. Fill stage restores the selected layer to the full frame.
The layout is saved locally on commit; leaving Arrange hides the handles,
not the composition. Disabling a layer retains its placement for later.
The stage preview supports landscape (1280 × 720) and portrait
(720 × 1280) reference canvases via the Format selector. Each format remembers its own normalized geometry and stack order. The
first switch seeds the new format from the current arrangement; subsequent
switches restore its independent layout. Existing layer documents resize without
reloading. Individual source URLs and individual preview canvas settings
are unchanged. Copy Stage URL includes committed geometry and order, not an
in-progress drag; the copied URL is viewport-relative, so set the OBS
browser-source dimensions to the displayed reference size or a matching
aspect ratio. OBS dimensions are not modified remotely.

Snap aligns moved edges/centers and resized bottom/right edges with stage
and enabled peer-layer edges/centers within a small screen-space tolerance.
Guide lines show the alignment during a drag. Hold Alt to bypass snapping
temporarily, or clear Snap for free movement. Numeric fields and keyboard
nudges are exact controls and do not snap.

While Arrange is active, the toolbar Undo/Redo and Ctrl+Z / Ctrl+Shift+Z
operate on whole-stage layout changes (geometry, stack order and format).
Each completed drag is one undo step; canceled drags and no-op changes do
not add history. Up to 50 session-local steps are retained independently
of per-overlay appearance history. Committed undo/redo states persist
locally; reopening the editor starts a fresh history.
## Reuse compositions

Open **Composite → Arrange → Compositions…** to save the current stage
under a name, recall it, or delete a saved entry. A composition includes
both format layouts (when initialized) and the selected format. Loading
one is a single stage undo action. Saving a duplicate name is rejected
rather than silently overwriting it. Up to 32 named compositions are
stored locally; deleting an entry does not change the current stage.

Compositions intentionally do not capture appearance, enabled layers,
provider/channel selection, account credentials, or the local backdrop.
Use the existing overlay presets for appearance and workspace switches
for layer visibility. Copy Stage URL uses the currently selected format.

The existing all-user-settings JSON backup now carries the current
arrangement and named composition library. Importing a backup containing
stage data replaces these and starts fresh stage history. An older backup
without the optional stage section leaves the local composition library
and current arrangement untouched. No native endpoint or live connection
information is stored in the stage section.

The versioned stage snapshot lives in the URL fragment. It is independent
of the Studio's storage profile and keeps rendering after the Studio closes.
Each layer reuses its existing same-origin source page, with its original
renderer, moderation, connection and disposal paths. The stage schema also
uses normalized percentage regions and explicit layer order; the Studio
exports its committed arrangement.

Snapshots are bounded to a 32,768-character fragment and at most four
distinct layers. Invalid snapshots render nothing. No arbitrary child URL,
preview flag, profile or control command is accepted. The original source
links, local control dock and single-view Portable HTML export are unchanged.
An explicitly paired native Chatterino endpoint remains in the fragment;
treat paired URLs as private, just as with individual paired source links.

## Live layout synchronization (local relay)

Run the normal local relay (`pnpm live` or `pnpm dev`) and open Studio on
its printed 127.0.0.1 address. Open **Live layout…**, enter a target name
(such as `main`), select **Publish & sync**, then **Copy live stage URL**.
Use that URL in an OBS Browser Source. Set the dimensions manually to
the matching landscape or portrait aspect ratio.

A named target is scoped to the current format. Publishing explicitly
replaces its saved stage; committed placement, resize, stacking,
composition loads, appearance changes, enabled-layer switches and stage
undo/redo update it thereafter. Pointer
drafts and canceled drags are never published. Switching formats pauses
publication to the attached target until its format is selected again.
Stop sync or close Studio to stop new edits. Reopen Studio and explicitly
publish to the same name and format to resume; attachment is not restored
automatically. An already in-flight write may finish after Stop.

The relay persists up to 64 named format-scoped stage records in
`.stage-layouts.json` (local ignored storage). The live URL includes its
original stage snapshot and a layout name/format; a missing record or
temporary disconnection leaves the snapshot or last valid layout visible.
EventSource reconnects automatically. The relay stores validated geometry,
canonical per-view appearance queries and enabled-layer identifiers. No
provider URLs, credentials, channel names or arbitrary transport flags
are written to the stage store. Only trusted same-origin loopback requests can
publish, and the server checks the expected revision before accepting
each write. A conflicting editor stops syncing and must explicitly
publish again. The UI reports relay save status, not OBS render
acknowledgement. The relay's current record is independent of the
editor backup, and importing a stage backup stops attachment.

New live URLs use a version-2 snapshot and layoutContent=1. They carry
all four layer definitions, including initially disabled layers, as
fallback. Existing version-1 geometry-only live URLs continue to update
geometry and stacking without changing their appearance or membership.
An older runtime that does not understand version 2 rejects the new
snapshot rather than accidentally displaying disabled layers.

Live appearance changes use the existing renderer settings path through
an explicitly stage-owned same-origin parent channel, without replacing
the mounted document. Geometry uses CSS. Disabled layers are removed
and disposed, not merely hidden; enabling one starts a fresh renderer,
using its original source transport and latest appearance. Its old
visible history is not guaranteed to survive disabling. Other mounted
layers retain their documents; settings that intentionally clear or
evict content (for example emote safety or capacity changes) retain their
normal behavior. A fully disabled stage renders blank.

Provider/channel selection and paired native endpoints remain fixed by
the source URL and original local relay behavior; no hosted or cross-
machine synchronization is implied. The ordinary **Copy Stage URL**
remains an immutable, independent version-1 snapshot.

## Runtime boundaries

The standard stage uses embedded source documents. The
nested source documents retain independent settings, rendering and audio
policies. Local stages now own one relay WebSocket per stage, opened when
the first local live layer subscribes and closed after the last leaves.
Only explicitly marked, same-origin child documents belonging to that
stage subscribe through the parent. An unavailable parent falls back to
the existing independent client. Native-paired, browser-direct and hosted
transports retain their existing behavior. Standalone sources and Studio
preview transport are unchanged.

The owner fans out normalized packets and reuses the relay's 50-message
bounded moderation-aware replay and current widget projection. A late
layer receives the latest status, current widgets marked as replay, and
surviving messages marked as replay (chat only); past alerts are not
replayed. Identity updates and moderation affect the shared replay even
while chat is disabled. A relay reconnect clears the late-join chat cache
until the fresh snapshot; the widget snapshot replaces cached state.
Existing layers follow their usual renderer reconnect behavior. No
credentials, new upstream provider connections, or persistent chat
storage are introduced. Independent stages each own their own local
socket; this is not a cross-stage pool.

Changing the snapshot fragment remounts the layers and can reset visible
history. Richer stage cue authoring and broader cross-platform native OBS
CEF qualification remain future work.

The stage owns an isolated choreography channel for its mounted children.
Matching nonzero groups and the existing Wall authority rules apply;
standalone sources retain their original channel. See
[Choreography](choreography.md#composed-stage-isolation).

## Portable stage HTML

In Composite, choose **Download Stage HTML**. Set OBS Browser Source to
**Local File**, select the downloaded file, and use the indicated
reference canvas dimensions (1280 × 720 or 720 × 1280). The snapshot
captures enabled layers, committed geometry and stacking, resolved
appearance, choreography settings and current supported source selection.

The generated HTML includes the existing portable renderer template once
on disk, and a stage shell that mounts each enabled view as an embedded
document. The shell owns one shared direct or explicitly paired
Chatterino transport per selected room, reuses the bounded replay/widget
cache, and owns its isolated choreography channel. No Studio host,
companion service (unless explicitly paired), extra application files,
live layout subscription or shared worker is required. It does not
export live history, profiles, ordinary account keys or editor state.
Twitch/Kick follow the same portable provider rules as solo downloads;
YouTube/TikTok require matching explicit native pairing grants rather than direct delivery. An explicitly
paired file must remain private. Internet and external provider assets
remain necessary for direct live chat and remote artwork. The file is a
fixed snapshot, not a continuously synchronized live target.

The built Chromium smoke exercises the actual Studio download, shuts
down the Studio host, loads the file independently, verifies four
renderers, portrait geometry/stacking, 36px chat, emote art, and
moderator-triggered coordinated effects, with one anonymous Twitch
IRC socket using a controlled fixture and no additional local files.
Native Linux OBS 32.2.0 / CEF 127 Local File qualification
(`pnpm exec tsx tests/manual/stage-obs-smoke.mts --portable`) uses
an isolated temporary profile, software GL and a controlled
Chatterino-compatible scoped SSE feed. It verifies one connection,
chat, geometry and raid choreography without a Studio server.
Direct-provider network access in native CEF, actual bridge discovery
for a multi-layer file, GPU performance, other platforms and physical
audio remain unqualified by these new tests.

## Look Kits

**Composite → Look Kits…** applies a coordinated visual identity
independently of stage compositions and choreography. Capture a custom
look or use a built-in kit. See [Look Kits](look-kits.md) for the
allowlist, palette inheritance, and live/portable behavior.

## Fast stage output

When available, **Copy fast URL** uses a shared-document stage rather than separate embedded renderer documents. **Copy fast live URL** is available for eligible local named layouts. **Download fast HTML** creates the corresponding portable snapshot. The standard stage and standard HTML export remain available.

Eligibility depends on the transport and layer settings: local fast stage URLs use the loopback relay's current source set; browser-only fast URLs require identical explicit Twitch/Kick rooms and provider preference across layers. Native pairing, per-layer source overrides and incompatible history/debug settings can prevent fast URL export. Fast portable HTML supports compatible explicit native grants or public direct sources. Use the offered standard output when fast output is unavailable. This is an alternative composition runtime, not a guarantee of improved FPS or lower GPU usage on every system.
