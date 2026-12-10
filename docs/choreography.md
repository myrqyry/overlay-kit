# Cross-overlay choreography

Set **Choreography group** to the same nonzero number (1–99) in the Wall, Chat, Avatars and Events inspectors. Zero is off. Use exactly one publishing Wall per group, and matching profile names (or no profile name) and live room memberships. Standalone pages must share an origin and browser storage partition. A composed stage uses its own in-document channel (see below). The control lives in Triggers for Wall, Chat and Events, and Behavior for Avatars.

The Wall is the authority: configure its existing command and channel-event rules, such as `!hype -> confetti @mods 6s` or `raid -> spotlight 8s`. Enable Emote chorus reactions to coordinate chorus bursts too. The publisher uses its own live transport input, admission filter, role checks, event replay checks, trigger cooldowns and deduplication. Generic chat BroadcastChannel packets cannot authorize shared cues or contribute to a coordinated chorus. Only rooms established by the live source selection or relay membership can participate. A Chat source enrolled in choreography receives shared live cues instead of running its independent live trigger rules. Turn the group off to restore independent behavior. Preview and portable file sources remain independent; preview tests do not publish shared cues.

| View | Reaction |
| --- | --- |
| Wall | Configured effect or existing emote chorus burst |
| Chat | Spotlight |
| Avatars | Confetti and hop for existing actors (does not create viewers or thoughts) |
| Events | Pulse; command/chorus may play the configured alert chime when the queue is idle and unpaused |

Events retain their normal alert queue and event-specific chimes for actual social signals; shared event cues do not replay alert audio. Command/chorus audio uses the existing sound owner, volume, mute and browser gesture policies (Auto selects arcade). No new audio context is needed. The wall's trigger surface shares its exclusion clip, including on live setting changes.

The cue channel sends only version, room, bounded event identifier, cue kind, rule key, effect and timing. Recipients validate packets, match room membership, deduplicate for 60 seconds (up to 512 entries), reject expired and out-of-order cues, cap incoming effect churn, and expire against sender time. No acknowledgement or rebroadcast is performed. Reconfiguration and disposal close the channel and end its visual. This is coordinated best-effort presentation, not guaranteed frame-accurate playback or authenticated messaging: BroadcastChannel cannot protect against malicious scripts already running on the same origin. Multiple publishing Walls are not a supported authority configuration. No provider credentials or message content are broadcast in cue packets.

## Qualification

Six new tests cover room/profile/group matching, bounded IDs, invalid/stale packets, cue expiration and teardown, avatar celebration, settings scope and reuse of the existing idle audio owner. 920 tests in 175 files, TypeScript, local/hosted/Pages/portable builds passed. The real Chromium fixture opens four live source pages plus mismatched group, room, profile and a preview. A controlled local WebSocket sends normalized synthetic chat and social events; the real BroadcastChannel coordinates authorized commands, raids and chorus, blocks generic bridge authorization, ignores a repeated command, excludes other scopes and maintains the wall exclusion clip. Initial fixture used an incorrect chorus query key; corrected to the actual `chorus=1`. Live provider behavior, browser audio activation in OBS, cross-process OBS storage partition compatibility, and native OBS CEF are not tested.

### Optional paired trigger sounds (development update)

A validated `sound:name` clause on a publishing Wall rule travels as an optional allowlisted value in the existing cue packet. Legacy packets without the value are unchanged. The Events follower is the only coordinated sound owner; it uses its configured volume, skips sound while an alert or quiet gap is active, and honors explicit `sound:off`. Independent sources may play their own explicitly paired chime, so do not enable multiple independent audio owners for the same stream. See [trigger syntax](overlay-triggers.md#syntax).

### Priority-aware delivery

Updated publishers send optional validated priority metadata with accepted rules: provider events 3, staff-only commands and chorus 2, viewer commands 1. Updated followers keep the active deadline when a lower tier arrives, and higher priority may bypass the 200 ms churn guard. Absent priority uses legacy kind defaults. Equal-priority delivery still has the existing churn guard. Legacy-only Wall burst decoration can continue locally, but an active provider cue suppresses its fallback coordinated publication. No cancellation packet or distributed leader election has been added. See [trigger arbitration](overlay-triggers.md#priority-aware-cue-arbitration).


### Composed stage isolation

A stage owns a private cue channel for its mounted layer documents.
Matching nonzero choreography groups continue to enable coordination;
the Wall still authorizes the configured rules and followers retain
their original timing and priority policy. Separate stages and standalone
sources no longer exchange stage cues, even when they have the same
group, room, and origin. There is no additional switch or provider
connection. A standalone source still uses the existing BroadcastChannel
path. If an explicitly stage-owned child cannot access the stage owner,
it does not fall back to the ambient cue channel.

The stage accepts only its mounted children and only the Wall can
publish. Queued delivery is fenced against removal or replacement of
either endpoint; followers joining later receive no past cue. Removing
the Wall or closing its group ends matching followers' current cue
visuals and timers. A stage with no participating Wall has no shared cue
authority; followers enrolled in a group still do not execute independent
live trigger rules. Existing standalone group controls and per-view
settings are unchanged. This is an isolation boundary between normal
stage instances, not protection from arbitrary trusted-origin scripts.

The expanded built-stage Chromium smoke verifies a coordinated raid
across all four layers, a second same-group stage with no matching Wall
rule remaining unaffected, and ambient standalone cue rejection.
Native Linux OBS 32.2.0 / CEF 127, with an isolated temporary profile and
controlled local relay, verifies coordinated raid effects across Wall,
Chat and Avatars, cancellation when the Wall is removed, retained chat
identity, and one shared relay WebSocket. Frame-exact synchronization,
audio output, actual provider traffic and other platforms are not
established by these tests.

### Studio choreography editor

Open **Composite → Choreography…** to configure the shared group,
participating layers and existing Wall rules together. The dialog shows
each layer's current group and enabled state, warns about followers without
a participating enabled Wall, and validates the rules and group before
Apply. Select all/none changes participation, not layer visibility.
Load examples replaces only the unsaved rule draft. Cancel leaves the
committed settings unchanged.

Apply explicitly unifies the selected layers under the chosen group and
sets unselected layers to zero. A mixed-group configuration is identified
on opening the dialog; it is not changed until Apply. Rules remain stored
when coordination is disabled. The settings are the existing per-overlay
options, not a second cue engine or composition-specific rule store.
Consequently Apply updates the current solo source URLs and attached
source profiles too; an attached live stage receives the combined settings
in its normal committed update. Existing static URLs do not change.
History remains per overlay for appearance/rules, separate from stage
geometry history; undo each changed overlay in its inspector.

The built Chromium stage test exercises draft cancellation, invalid-rule
rejection, missing-authority warning, four-layer apply to a running live
stage, a real normalized raid fixture, retained chat content, static
isolation and disabling participation again. This is authoring, not a
live test-cue or visual rule-graph editor.

### Visual Wall rule authoring

The choreography dialog now includes a visual rule builder. Select an
existing rule from the draft or add a new one. Event-specific fields expose
command access, reward identifiers, chorus/raid/gift/cheer thresholds,
Wall effects (including temporary Colorway palettes), duration, cooldown,
chime and emote particles. The generated line and priority are shown
before adding or replacing the rule. Remove affects only the selected
draft entry. The original parser remains the validation authority, with
its existing 12-rule and 2500-character limits. Advanced rule text is
available in a collapsible section; invalid text must be fixed before
visual editing. Field edits must be added/replaced or discarded before
Apply. Rules retain their order, and comments/other lines are preserved
within the draft; committed rule text uses the existing canonical
serializer.

Preview effect mounts a temporary actual Wall renderer configured with
only the selected draft rule. It is silent, runs on explicitly synthetic
preview input, skips live capability discovery, parent live packets and
the ambient chat bridge, and does not participate in choreography.
Broadcaster-only commands receive a synthetic broadcaster identity in
preview mode. The temporary document is removed on rule selection,
save/discard, repeat preview, or dialog close. Preview tests a Wall
effect, not the entire stage, live authorization, cooldown behavior
across rules or physical audio. Apply remains the existing combined
stage settings transaction.

The built Chromium stage smoke verifies visual add/replace/remove,
permission and artwork clauses, rejection of invalid duration, a real
unsaved broadcaster-only confetti preview with zero WebSocket
constructors in its iframe and no effect in the running stage, followed
by applying a thresholded raid rule to the live stage. Parser tests
cover round trips and editing limits.

### Full-stage rehearsal

Choose **Rehearse draft stage** in the choreography dialog to capture
the currently enabled layers, unsaved validated choreography, resolved
appearance and committed geometry in a separate stage. It renders at
the selected reference canvas size (1280 × 720 or 720 × 1280) and is
scaled to fit the dialog. Send sample chat, a channel event with a
chosen count or reward ID, a command with a chosen sender role, or an
emote chorus of 2–20 distinct synthetic viewers. The same trigger
director, chorus detector, priority arbitration and stage cue hub
execute the scenarios. The stage does not need an upstream provider.

Rehearsal explicitly disables live discovery, relay subscription,
ambient chat bridge, live profile sync and audio; all synthetic traffic
is scoped to its own mounted children and rehearsal room. The stage
only accepts validated scenario descriptors from its same-origin
parent and never forwards them to a provider or ordinary live stage.
Reset / reload draft disposes the previous rehearsal and captures the
current valid draft, resetting cooldowns and visible history. Closing
the dialog disposes the entire rehearsal. No draft is published until
the ordinary Apply action.

The Chromium integration test verified a 720 × 1280 portrait render,
zero WebSocket constructions in all five rehearsal documents, a
below-threshold raid and unauthorized viewer command, an authorized
moderator command, four-layer raid coordination, protection against
lower-priority interruption, a three-viewer chorus, disposal, and
an unaffected running live stage. This is manual scenario rehearsal;
not a deterministic recording/replay timeline or an audio/GPU benchmark.
