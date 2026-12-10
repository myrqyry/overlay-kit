# Look Kits

Open **Composite → Look Kits…**. Choose a curated look or capture the
current appearance as a named custom kit. The dialog shows four layer
summaries with palette swatches, material/typeface and movement.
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
