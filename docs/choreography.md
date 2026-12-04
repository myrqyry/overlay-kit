# Cross-overlay choreography

Set **Choreography group** to the same nonzero number (1–99) in the Wall, Chat, Avatars and Events inspectors. Zero is off. Use exactly one publishing Wall per group, and matching profile names (or no profile name) and live room memberships. All pages must share an origin and browser storage partition. The control lives in Triggers for Wall, Chat and Events, and Behavior for Avatars.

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
