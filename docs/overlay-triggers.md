# Chat commands and channel-event overlay triggers

Overlay Kit supports **opt-in**, independent event/command rules for **Chat** and **Emote Wall**. Rules use the existing ChatBus message and social-event feeds, without additional provider connections, script injection, or changes to moderation.

## Configure and test

1. Open Chat or Emote Wall in the control room and expand **Triggers**.
2. Click **Load examples** or enter your own rules, one per line. No effects are active by default.
3. Choose a command in **Command tester** and click **Test command**, or click **Test channel event** to audition the first configured event rule. These affect only the enabled preview.
4. Copy the browser-source URL or save a preset. Rules are view-specific and hot-update without reloading or clearing the scene.

## Syntax

    !hype -> confetti @mods 6s
    !rain -> rain @any 5s
    raid -> spotlight 8s
    subscription -> holo-foil 7s
    cheer >= 500 -> confetti cd:20s sound:arcade 8s
    !hype -> pulse @vip cd:10s sound:marimba 4s
    !subdance -> rain @subs 5s
    raid -> palette:Synthwave84 10s
    !paper -> style:paper @mods 8s
    !retro -> style:phosphor @vip 6s
    !hype -> confetti @mods art:emotes 6s
    !rain -> rain @subs art:emotes 8s
    chorus:5 -> confetti art:emotes 6s
    chorus:8 -> palette:Synthwave84 cd:30s 8s

Format: trigger [>= integer] -> effect [@permission] [cd:Ns] [sound:name] [art:emotes] [duration]. Optional right-side clauses can appear in any order, at most once each. Each rule lasts 2–12 seconds (6s by default); at most 24 rules and 2,500 input or canonical saved characters. Comments starting with # are ignored. Invalid imported rules remain ignored; Studio rejects an invalid draft without applying it and displays line-specific errors. Malformed clauses never widen a rule. An overlength input is rejected rather than truncated into an unintended rule. Commands are exact leading tokens (case-insensitive), not arbitrary substring matches.

**Numeric gates:** positive integers up to 999,999,999. Cheers use explicit Twitch Bits, raids use reported viewer count, gift subscriptions use explicit gift quantity, and donations use explicit Kick gift amount in Kicks. TikTok likes use only the positive count in the individual provider batch, never the cumulative total. Fiat donations, TikTok gifts, fractional and missing measurements do not satisfy these numeric rules. The highest qualifying threshold wins within a selector; first rule wins equal thresholds. A plain selector acts as fallback for lower or missing measurements. Exact reward-ID selectors continue to take precedence over generic reward rules. A matching rule blocked by cooldown never falls through to a less specific rule.

**Custom cooldowns:** `cd:1s` to `cd:600s`. Omitting the clause retains the old minimum 2.5 seconds or half the cue duration, whichever is longer. Cooldowns are shared per source, selector and threshold, not per viewer; the existing bounded 256-key map is retained. A new event may supersede the single active cue if it qualifies, is outside its own cooldown and has equal or higher priority.

**Paired chimes:** The input alias `chime:name` is accepted and saved as `sound:name`. `sound:bell`, `pluck`, `arcade`, `soft`, `marimba`, `glass-chord`, `lo-fi`, `fanfare`, `sparkle` or `off` (write each as `sound:name`). No remote URLs or custom audio uploads in trigger rules. Independent Chat/Wall sources play explicit paired sounds at 35% volume on admitted trusted live input only, using one lazy existing Web Audio player per source. Studio and generic bridge samples remain silent. In a choreography group the publishing Wall and follower Chat/Avatars do not play the paired sound; the receiving Events source is the audio owner and uses its configured alert volume, only while idle and outside a quiet gap. An explicit chime may play even when the default Events chime is off; volume zero still mutes it. `sound:off` explicitly suppresses the paired cue including the legacy coordinated command chime. If an Events card is already active, the cue chime is skipped rather than interrupting it. Use one Events audio owner per group. Audio follows browser autoplay policies; blocked live sounds are dropped, never queued for later. No physical-audio or native OBS guarantee.

**Permissions:** The input alias `@sub` is accepted and saved as `@subs`. @mods is the default and accepts normalized moderator or broadcaster roles; @broadcaster restricts to broadcaster/owner; @any explicitly allows everyone; @vip accepts explicit VIP or staff roles, and @subs accepts explicit subscriber/member/founder or staff roles. VIP alone is not a subscription. Cosmetic badges and untrusted chat text do not grant permissions. On providers without reliable staff role information, staff-only commands may not match. Use @any only when a public command is intended.

**Supported channel events:** follow, raid, subscription, gift-subscription, cheer, donation, reward-redemption, shoutout, ad-break, stream-online and stream-offline, plus the TikTok activity selectors below, when the connected ChatBus provider actually emits them. No absent provider capabilities are fabricated.

## Effects

| Name | Available on | What happens |
|---|---|---|
| pulse | Both | Animated ring and subtle emphasis on the existing content |
| confetti | Both | 22 bounded, seeded particles |
| glitch | Both | Brief scanlines, split-light effect |
| spotlight | Both | Animated center vignette |
| rain | Both | 18 blue falling streaks |
| holo-foil, ink-wash | Wall | Temporarily activate existing local wall material packs |
| bounce | Wall | Temporarily use the existing Bounce motion mode |
| fireworks, spiral, fountain, conga, pyramid, fling-stick, rain-bounce, small-pyramid, wave, heart, code-lines, coaster, stampede, cube, gg, domino, march, pyramid-collapse, pinball, dance, orbit, text | Wall | Choreographed emote or abstract particle spectacles |

All effects restore the **latest configured base style or motion** on expiry, supersession, clear or disposal. Only one active cue is displayed per browser source. Presentation mounts as a pointer-events-none sibling to the view and never changes message IDs, lifetimes or moderation behavior.

## Temporary appearance actions

Chat supports `style:plain`, `style:paper` and `style:phosphor`; Wall retains its existing holo-foil, ink-wash and bounce actions. Chat and Wall accept `palette:original` or a case-sensitive ID from the bundled Colorway palette picker (for example, `palette:Synthwave84`). These are explicit action selectors, not additional right-side clauses. Bare paper/phosphor actions remain unsupported, unknown palettes and external style names are rejected, and no user-supplied CSS or script is executed.

The active appearance is projected over the latest source settings. The cue mounts a short, existing style-sheen animation; the style or palette switches at activation and restores at expiry, supersession, rule reconfiguration or clear. This is a temporary swap, not continuous interpolation of every CSS property. A source's saved settings, preset and copied URL never acquire the temporary value. Existing chat rows, message identity, moderation and lifetime remain under the original scene. Chat crisp-key mode retains its plain style even during a style cue. Colorway changes affect existing theme surfaces and Wall halo/cue colors, not the underlying emote artwork.

A palette action in a coordinated publishing Wall changes that Wall's appearance only. Followers receive the ordinary coordinated cue (pulse on the wire, mapped by the existing follower view policy); palette IDs do not cross the choreography channel. A coordinated Chat follower does not execute independent local rules, consistent with the existing single-authority model.

## Live moderation

Chat rows render without waiting. Trusted live message effects, including Wall and Avatar activity, chat-command effects and Emote Chorus, wait one second. Matching message deletions, user clears and source clears cancel pending effects before they appear. The pending queue holds at most 256 messages per source runtime; when full it skips new effects rather than releasing them early. The command tester, synthetic previews and non-message social events do not wait. Provider moderation coverage and delivery timing vary.

## Emote-powered particles

Add `art:emotes` to a confetti or rain rule (Chat or Wall), or to any of the twenty-two Wall spectacles below. Non-particle effects reject the clause. Without it, confetti and rain retain their abstract particles; Wall spectacles use a bundled static smile emote. An admitted live command can use the base emote images in its own normalized message; a live social alert can use exact, validated, unlayered quote artwork when available. A missing or failed spectacle image falls back to the bundled static smile; confetti/rain retain the abstract particle. Studio Test command uses eligible observed emotes from the currently connected preview channels, or a local sample image when disconnected; ordinary synthetic event tests without quote evidence use the appropriate fallback.

The source considers a bounded number of fragments, chooses up to four distinct absolute HTTP(S) artwork URLs without credentials, and cycles them through the existing 22 confetti or 18 rain particles, or up to 60 Wall spectacle sprites. The original animation and stage clipping are retained. Artwork uses the intended particle height and its intrinsic aspect ratio, centered on the motion anchor; wide emotes can overlap neighboring formation slots instead of shrinking to fit a square. No provider lookup, image proxy, extra timer or animation loop is introduced. Particles use base artwork only, not FFZ modifiers or stacked layers. Known flagged or hidden artwork is excluded even when normal chat filtering is off. Static-only mode requires explicit nonanimated command artwork, and does not use projected event quotes because original effect flags may be absent. Reduced-motion sources do not request particle images while that preference is active; the existing CSS hides particles if the preference changes.

Replay and generic bridge messages cannot supply image particles. Choreography packets never include image URLs: the local publishing source can show emotes, and followers retain their own ordinary cue presentation. Artwork is discarded on cue replacement, expiry, configuration changes and disposal. Moderation, artwork-policy/ignored-user changes, source removal, source-membership changes and loss of live intent conservatively cancel active artwork cues; this can also cancel a cue for an unrelated moderated message. Cancellation retains the director's existing deduplication and cooldown state. Image loading uses no-referrer requests; the browser controls remote image decoding, caching and resource limits. Known metadata is not a guarantee of safe or static images. This mode does not provide a separate named channel-emote picker.

## Organic emote chorus triggers

A `chorus:5 -> confetti art:emotes 6s` rule activates when five distinct identified viewers share the same normalized emote in a rolling eight-second window. Use any threshold from 2 to 20; bare `chorus` means three, and `chorus >= 5` is normalized to `chorus:5`. These are local detector observations, not invented provider events. No role gate is required or accepted. The existing cooldown, palette/style, sound and particle clauses work where their effects are supported.

The rule enables detection without requiring the legacy Wall Emote chorus reactions toggle. Chat and Wall may run independent rules; in a nonzero choreography group the designated Wall is the sole publisher and Chat follows its existing coordinated cue policy. One detector per source evaluates the configured thresholds independently, including three when the legacy Wall reaction is enabled. Each threshold has the original 12-second per-emote detector cooldown, plus the configured director cooldown per source and threshold. If several levels qualify in one observation, the highest newly qualified rule is chosen; a lower threshold does not block a higher threshold later in the window. An admitted command in the same message takes precedence over a chorus trigger and only its coordinated cue is published; an enabled legacy Wall burst can still occur.

The detector uses provider emote identity, platform/channel, explicit viewer ID or username, and scoped message deduplication. It retains at most 20 recent distinct viewers per emote bucket, 128 buckets, 512 dedup entries and 512 threshold cooldown entries, and inspects at most 64 message parts. It is a bounded approximation under extreme churn, not an exact attendance counter. Ordinary displayed chat can hide emote-only messages without suppressing organic detection. Filtered emotes and ignored users do not count. Replay and generic bridge traffic cannot contribute when organic rules are configured; legacy-only ungrouped Wall behavior remains compatible. No extra provider connection, timer, or background analysis is introduced.

Moderation removes contributions and conservatively cancels the active local chorus cue; rule changes, ignore/artwork policies and source membership/loss reset observations. A previously published coordinated cue expires normally on followers. `art:emotes` selects only the qualifying emote's sanitized base artwork, not every emote in the last message. Studio Test channel event can test a configured chorus threshold with a synthetic local sample; local dock test-event accepts a selector such as `chorus:5`. These tests are silent, do not feed the detector and never publish choreography.

## Priority-aware cue arbitration

An accepted cue holds its priority until its original deadline. Provider celebration rules (including raids, subscriptions, gifts and cheers) have priority 3. Staff-only command rules (@mods and @broadcaster), organic chorus rules and typed TikTok audience activity have priority 2. @any, @vip and @subs commands have priority 1, even if the sender happens to be staff: the configured rule determines priority, not cosmetic badges or an inferred rank.

A higher or equal priority cue can replace an active cue subject to the existing rule cooldown. Lower priority input is discarded, not queued, and does not reset the active deadline or spend the rejected rule's cooldown. Its message/event identity is still deduplicated. No priority syntax or extra timers are needed. Clear, moderation cancellation, reconfiguration and disposal keep their existing semantics.

The coordinated Wall publisher includes the accepted rule priority, including temporary appearance actions mapped to a wire pulse. Followers validate the allowed priorities for each cue kind, retain the active sender deadline against lower priority packets and allow an immediate higher priority cue through the existing 200 ms churn guard. Older v1 packets without priority use conservative defaults (event 3, chorus 2, command 1); older receivers do not enforce the new field. Legacy Wall chorus bursts remain local decoration and cannot publish a fallback coordinated cue over an active provider cue. Followers retain their prior cue until its own deadline if a local cue is canceled early. The existing one-publisher/same-origin trust boundary is unchanged.

## Golden-ratio motion tuning

Triggered effects now share a **measured arrival → hold → release** sequence. This is a visual art-direction heuristic, not a claim that phi is inherently optimal for motion. Timing uses phi = (1 + sqrt(5)) / 2 (about 1.618): a 6-second cue gets approximately **334 ms to arrive** and **540 ms to release**, with the remaining time left for the content. A two-second cue has a shorter 220 ms arrival and 356 ms release. Timing comes from the pure helper src/golden-motion.ts; the ChatBus trigger director still owns the sole logical cue timer.

- Confetti and rain use **golden-angle spacing (about 137.51 degrees)** and a low-discrepancy horizontal distribution rather than repeatable columns or runtime randomness. Delays, drift, scale, fall durations and repetitions are bounded to the cue lifetime.
- The palette is muted pearl, mint, lilac, rose and pale cyan rather than full-saturation cycling hues. Easing, curved movement, restrained layering and a soft style sweep create hierarchy without taking over existing emote content.
- Emphasis leads at arrival, then makes way for the original chat/emote content; the scene fades out as a cue expires. Each cue builds a **new disposable scene element**, restarting CSS animations even for consecutive copies of the same effect without forcing layout.
- The underlying Chat/Wall animations, message layout, moderation, filters and user-selected base style defaults remain unchanged. Reduced-motion mode keeps a still caption/treatment, hides moving particles, and preserves cue expiration.

## Safety and compatibility

Message IDs and event IDs are deduplicated; ID-less valid events use a bounded actor/time/source fingerprint. Explicit replay-origin channel events are ignored. Unless explicitly overridden, each rule has a per-source cooldown of at least 2.5 seconds or half its duration. Names use textContent, never HTML. There are no external styles, scripts or provider HTTP calls. Reduced-motion settings disable moving particles and flashes. Timer, filter and visual resources are disposed with the browser source.

Provider event availability depends on your connection and permissions. Test cues in the source preview before going live.

## TikTok audience activity — 2026-12-07

    tiktok-like >= 20 -> confetti cd:15s 6s
    tiktok-share -> pulse cd:10s 4s
    tiktok-join -> rain cd:15s 5s

These selectors consume Chatbus's typed TikTok system evidence, not
synthetic chat messages. The like threshold is the count in one
incoming batch. The cumulative like total is not a threshold, and
shares and confirmed joins have no numeric threshold. Activity
uses priority 2 so it cannot interrupt a priority-3 provider
celebration. Coordinated activity packets require a TikTok room and
explicit priority 2; older followers may ignore those new packets.

The Wall visual rule editor, silent audition and stage rehearsal
support these selectors. No new rules are enabled by default.
Both message and user deletion events use the existing source-scoped
moderation path. With the local TikTok relay, these rules work on
the shared-document stage without a separate service. Portable
and browser-direct TikTok remain unsupported.

## Per-view visual rule builder — 2026-12-07

Open Chat or Wall → Commands and channel events → Visual rule builder. The same builder used by the Stage choreography dialog now edits the selected view's saved rule text, including Chat temporary style actions and view-specific effects. Use Preview effect for a silent audition of the draft on the existing enabled Chat or Wall canvas, then Add/Replace in draft to save it to the source. The test rule has independent state and does not publish shared cues. The Stage choreography dialog retains its own isolated audition. Invalid drafts retain their text on blur and leave the prior source URL unchanged; loading presets or switching views restores saved settings. Closing the builder, its section or changing the visible options stops its audition. Existing first-match tie precedence, explicit normalized role authorization, sound ownership, 1-second minimum cooldown and canonical spellings remain unchanged.

## Wall spectacle effects

The Wall visual rule editor offers fireworks, spiral, fountain, conga, pyramid, fling-stick, rain-bounce, small-pyramid, wave, heart, code-lines, coaster, stampede, cube, gg, domino, march, pyramid-collapse, pinball, dance, orbit and text. These are opt-in stage-relative choreographed trajectories rather than physical collisions or normal emote movement. They use the existing cue duration, moderation, safe-zone clipping and artwork eligibility. For example, use `raid >= 20 -> fireworks art:emotes 6s` or `!fling -> fling-stick @mods art:emotes 5s`.


### Command tester

Open **Wall → Triggers → Commands and channel events → Command tester** to select any of the 22 built-in actions, even without loading a recipe. Choose **Test command**, **Replay**, or **Stop**. The lettering action accepts one to four letters or digits. Configured commands also appear in the selector, including custom aliases, with their saved role gate, duration and artwork choice; the synthetic sender has the required moderator or broadcaster role. Chat offers five built-in sample effects (pulse, confetti, glitch, spotlight, rain) and its configured commands, even with no saved rules.

The tester runs one rule silently on the existing enabled Wall or Chat canvas, alongside normal messages and emotes, using the actual command parser and native animation renderer. While connected, artwork-enabled commands automatically use up to four eligible emotes observed in the current connected channels, independent of whether live rules are configured. No history or other channels are used; a quiet channel without eligible artwork uses the normal renderer fallback. Disconnected tests use the bundled sample. The in-memory artwork is revoked on moderation, safety/ignore changes, disconnection or source removal. Replaying starts fresh test state without changing live cooldowns. Stop cancels only the audition and restores any still-active ordinary cue; newly arriving ordinary cues supersede an audition. It never enables rules, changes your source URL, sends real chat, or publishes choreography to other sources. Switching commands, closing the section or switching tabs stops the audition. There is one command-test action, which always uses the selected command rather than the first saved rule.

### Command action collection

In **Wall → Triggers → Commands and channel events**, select **Wall Command Actions (silent)** in the trigger recipe picker and explicitly replace the draft. This enables twenty-two moderator-only commands with 15-second per-command cooldowns and eight-second durations. Change the role gates or individual rules if you want viewers to participate. Live rules are empty by default.

| Command | Choreography |
|---|---|
| `!pyramid` / `!small-pyramid` | Bottom-up seven-row (28) / five-row (15) triangular formation, hold, disperse |
| `!fireworks` | Three staggered rocket launches, two concentric emote bursts per rocket, glowing trails, expanding rings and falling sparks |
| `!spiral` / `!fountain` | Sequential emote train following one three-turn outward spiral at constant artwork size / Six repeated symmetrical fountain jets, with tall inner streams and wider, lower gravity-driven arcs |
| `!conga` / `!stampede` | Rhythmic lines / rushing herd |
| `!wave` / `!heart` | Coordinated wave / pulsing heart outline |
| `!code-lines` / `!coaster` | Cascading columns / rolling track |
| `!fling-stick` / `!rain-bounce` | Fling to edges / falling and bouncing |
| `!cube` | 26 emotes form a hollow rotating cube with perspective scaling |
| `!gg` | 34 emotes form a fixed two-letter pixel-art GG |
| `!domino` | 24 emotes tip sequentially in two connected rows, holding the fallen pose |
| `!march` | 30 emotes advance in five coordinated ranks |
| `!pyramid-collapse` | 28 emotes assemble, hold, tumble into a scattered pile, and fade |
| `!pinball` | 24 emotes ricochet through reflected paths, with independent spin |
| `!dance` | 24 emotes sway, lean and hop in synchronized ranks |
| `!orbit` | A larger central emote and two counter-rotating elliptical rings |
| `!text HI` | Assemble one to four ASCII letters or digits from a 3×5 emote alphabet |

A spectacle with `art:emotes` first uses eligible artwork attached to its command, then recent eligible base emote artwork from the same room (up to four distinct URLs; at most 16 room entries, 60-second freshness). Only admitted, non-replay messages with the source's safety mode feed the cache. Moderation, disconnect, filter changes, rule changes and clearing revoke the cache. If no eligible art is available, a local static smile is used. The cube is a perspective-projected arrangement of flat sprites, not a mesh renderer; domino and collapse are authored choreography, not collision simulation. GG is a fixed formation; the separate text action supports one to four ASCII letters/digits (case-insensitive, GG when omitted). Invalid arguments are rejected rather than truncated. Arguments must be in the first text fragment; optional emote art can follow. Text commands retain the configured role gate and do not forward their arguments to synchronized follower views. Text formation uses at most 60 sprites and fits its motion anchors to the viewport width; extra-wide artwork can extend beyond those anchors. Pinball is authored reflected motion, not a game simulation. Several formations share one 17-pose CSS timeline. Spectacles remain bounded temporary cue sprites, not reservations of ordinary active wall items; base image only, not stacked modifiers. They use the existing trigger director, priority, cooldown and stage clipping; no additional animation loop or external service. Studio previews remain silent.
