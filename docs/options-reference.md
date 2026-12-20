# Settings and browser-source URL reference

Snapshot generated from `src/options.ts` (December 4, 2026), updated December 5. The source manifest is authoritative. All 216 definitions are grouped by overlay and inspector section. Defaults are raw canonical settings; copied URLs omit default values, encode booleans as 1/0, resolve inherited palettes and include only the selected view. Older link aliases are handled by `readOptions`. Each editable definition now owns its canonical default, optional editor applicability predicate, and optional preview policy. Untagged controls commit normally; only explicitly tagged live-range controls send transient slider updates. Hidden controls remain serializable. The retired `stripRows` and `chatStyle` compatibility defaults are intentionally outside the editable manifest. `diffFromDefaults(view, settings)` provides normalized per-view changes without discarding hidden values; URL-specific legacy disambiguation stays in `writeOptions`.

Use the control room to generate a complete source URL; the tables describe appearance/behavior parameters, not provider credentials or connection configuration. A setting may be hidden when incompatible with the selected layout. Examples: `avatars.html?avatarSpecies=mixed&avatarCommands=1`, `events.html?widgetCompact=1&widgetDimAfter=15`.

[Documentation index](index.md) · [Technical reference](../TECHNICAL.md)

## Wall (39 settings)

### Placement

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Broadcast safe area | `wallBroadcastSafe` | `off` | `off`, `action`, `title` | Inset the actual browser source content. Action-safe reserves 5% per edge; title-safe reserves 10%. Relative to this source, not the complete OBS scene. |
| Extra bottom clearance | `wallBottomClearance` | `0` | 0–30 %; step 1 | Additional percentage of the source height reserved for captions or player controls. Adjust to your actual scene; does not detect player chrome. |
| Reserve camera / HUD region | `wallSafeZone` | `0` | 0 / 1 | Keep a rectangular region transparent and relocate emotes outside it. Collision mode rebounds off the region. |
| Reserved region left | `wallSafeX` | `70` | 0–100 %; step 1 | Left edge as a percentage of the source width. |
| Reserved region top | `wallSafeY` | `70` | 0–100 %; step 1 | Top edge as a percentage of the source height. |
| Reserved region width | `wallSafeWidth` | `30` | 1–100 %; step 1 | Width as a percentage of source; clipped at the right edge. |
| Reserved region height | `wallSafeHeight` | `30` | 1–100 %; step 1 | Height as a percentage of source; clipped at the bottom edge. |
| Spawn region | `spawn` | `full` | `full`, `top`, `bottom`, `edges` | Distribute emotes across the screen or near an edge. |

### Artwork

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Colorway palette | `wallPalette` | `theme` | 169 manifest choices; use Studio picker | Colorway accents for wall halo, triggers and cue particles. Emote artwork retains its actual source colors. |
| Twitch subscriber GIFs | `wallGifs` | `0` | 0 / 1 | Optional: let Twitch GIPHY subscriber GIFs float on the wall as bounded image items. Off by default. Does not promote pasted GIF links or media from other providers. |
| Unicode emoji on wall | `wallEmoji` | `off` | `off`, `system`, `noto`, `twemoji`, `openmoji` | Add Unicode emoji from chat text alongside emotes. System uses the host native font (Apple artwork only on Apple devices). Off preserves current behavior. |
| Material | `wallStyle` | `original` | `original`, `cut-paper`, `ink-wash`, `boiling-ink`, `holo-foil` | Unmodified, cut paper, ink wash, animated boiling ink, or silhouette-masked holo foil. Combines with color and edge treatments. |
| Color treatment | `wallColor` | `original` | `original`, `soft`, `vivid`, `monochrome`, `warm` | Color treatment independent of the material and motion. |
| Edge finish | `wallFinish` | `none` | `none`, `halo`, `relief` | A separate soft halo or tactile rim. Mix with material and color. |
| Wall emote height | `wallSize` | `48` | 12–180 px; step 1 | Independent rendered emote height. |

### Triggers

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Choreography group | `wallCueGroup` | `0` | 0–99; step 1 | 0 is off. Match group, profile name and live room across sources. Publish authorized Wall rules and enabled emote chorus to matching live sources. Use one publishing Wall per group. |
| Commands and channel events | `wallTriggers` | empty | trigger-rules | One rule per line: !hype -> confetti @mods 6s or subscription -> holo-foil 8s. Stream transitions: stream-online -> pulse 5s. Reward-specific syntax: reward-redemption:REWARD-ID -> pulse 5s. Click Load examples for ready-made recipes. Optional clauses: cheer >= 500 -> confetti cd:20s sound:arcade 8s; commands accept @vip, @subs, @mods, @broadcaster or @any. Use chorus:5 for five distinct viewers sharing an emote. Use art:emotes with confetti/rain for actual message emote particles. Sound is opt-in; preview is silent. Temporary palette:Synthwave84 restores the latest base. |

### Capacity

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Emotes per message | `wallMaxPerMessage` | `0` | 0–20; step 1 | Zero is unlimited. Caps message-derived emotes, GIFs and Unicode artwork; optional chorus effects have their own budget. |
| Identical emotes per message | `wallMaxDuplicates` | `0` | 0–20; step 1 | Zero is unlimited. Counts the same base emote even when its overlay layers differ. |
| Maximum wall emotes | `wallMax` | `40` | 1–300; step 1 | Independent wall limit, unaffected by chat. |
| Wall emote lifetime | `wallTtl` | `15` | 1–600 s; step 1 | Independent wall lifetime in seconds. |

### Content

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Emote artwork filter | `wallEmoteSafety` | `off` | `off`, `flagged`, `static-only` | Hide provider-tagged sexual, edgy or flashing emotes; Known static also hides animated or unknown-animation emotes, animated modifiers and inline media. Changing mode clears this view. Not a guarantee of safe imagery. |
| Ignored usernames | `wallIgnore` | empty | user-list | Comma-separated usernames whose emotes should never enter the wall. |

### Movement

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Motion path | `motion` | `float` | `still`, `float`, `bounce`, `burst`, `orbit`, `sway`, `flutter`, `collide`, `figure-eight`, `pendulum`, `zigzag`, `gravity`, `fling-stick`, `fling-away`, `custom` | Physical paths rebound, fall or fly toward or away from the camera; Burst is a one-shot motion. |
| Motion speed | `speed` | `1` | 0.25–4 ×; step 0.05 | Multiplier for the selected path. |
| Travel distance | `distance` | `24` | 0–160 px; step 1 | Travel range for the looping paths; physical paths use speed instead. Hidden in Custom depth motion. |
| Trajectory | `wallMotionPath` | `corkscrew` | `straight`, `corkscrew`, `arc`, `zigzag` | Custom depth motion only. Straight travel, a tapered two-turn helix, arc or zigzag. |
| Depth direction | `wallDepthDirection` | `toward` | `toward`, `away` | Custom depth motion only. Choose foreground or distant impact plane. |
| Motion material | `wallMotionMaterial` | `rubber` | `rigid`, `rubber`, `gelatin`, `clay`, `paper` | Custom depth motion only. Changes deformation and rebound, independently of artwork style. |
| Depth of field | `wallDepthBlur` | `0` | 0–100%; step 5 | Softens artwork outside the focal plane in Custom depth. |
| Focus plane | `wallFocusPlane` | `100` | 0–100%; step 5 | 0 is distant, 100 is the foreground lens. |
| Depth lighting | `wallDepthLight` | `0` | 0–100%; step 5 | Distant dimming and desaturation; foreground brightening. |
| Motion softness | `wallMotionBlur` | `0` | 0–100%; step 5 | Approximate isotropic blur from projected translation and size changes. |
| Surface deformation | `wallSurfaceWarp` | `0` | 0–100%; step 5 | Optional phase-driven image displacement for Gelatin, Clay and Crumpled Paper in Custom depth; 24 active filters maximum. |
| Impact behavior | `wallImpact` | `stick` | `stick`, `bounce` | Custom depth motion only. Hold and slide, or damped depth rebounds and settle. |
| Travel duration | `wallApproachMs` | `0` | 0–3000 ms; step 50 | Custom depth only; 0 is automatic. |
| Travel pacing | `wallMotionEase` | `linear` | `linear`, `accelerate`, `decelerate`, `smooth` | Custom depth only. |
| Contact duration | `wallContactMs` | `360` | 0–2000 ms; step 20 | Custom depth Stick contact hold. |
| After impact | `wallRest` | `auto` | `auto`, `adhere`, `slide` | Custom depth only; rest independently of impact type. |
| Emote entrance | `wallEnter` | `none` | `none`, `fade`, `pop`, `drop`, `slide`, `spin`, `unfurl`, `spring`, `echo-print`, `impact`, `assemble`, `comet`, `color-bloom`, `prism-reveal`, `pigment-wash`, `blur-focus`, `curtain-wipe`, `glitch-split`, `dissolve`, `split-flap`, `fold-collapse`, `iris-open`, `diagonal-reveal`, `rubber-stamp` | How artwork appears, independently of ongoing movement. |
| Entrance duration | `wallEnterMs` | `340` | 100–1500 ms; step 20 | Time for each emote to appear. |
| Emote exit | `wallExit` | `none` | `none`, `fade`, `shrink`, `drift`, `sink`, `spin`, `lift`, `tumble`, `flip`, `spring`, `shatter`, `vortex`, `fold-away`, `color-drain`, `prism-dissolve`, `afterglow`, `blur-out`, `curtain-close`, `glitch-split`, `dissolve`, `split-flap`, `fold-collapse`, `iris-close`, `diagonal-wipe`, `rubber-peel` | How emotes disappear on natural expiry; moderation remains immediate. |
| Exit duration | `wallExitMs` | `260` | 100–1500 ms; step 20 | Time before expired artwork is detached. |
| Interactive field | `wallField` | `none` | `none`, `constellation`, `recursion`, `magnetic`, `repel`, `vortex`, `cohesion` | Replaces individual motion with links, feedback trails or physical interactions. |
| Field strength | `wallFieldStrength` | `1` | 0.25–3×; step 0.05 | Physical fields only; scales force. |
| Neighbor radius | `wallFieldRadius` | `240` | 60–600 px; step 10 | Physical fields only; local interaction distance. |
| Wind | `wallWind` | `0` | −400–400 px/s²; step 20 | Horizontal acceleration in shared-plane physics. |
| Extra gravity | `wallGravity` | `0` | −600–600 px/s²; step 20 | Additional vertical acceleration; negative lifts. |
| Raid shockwave | `wallRaidShockwave` | `0` | 0 / 1 | Opt-in radial impulse on normalized live raids; replay ignored. |
| Shockwave strength | `wallShockwaveStrength` | `1` | 0.25–2×; step 0.05 | Impulse multiplier; visible when Raid shockwave is enabled. |
| Emote chorus reactions | `chorus` | `0` | 0 / 1 | Opt-in: when 3 different chatters send the same emote within 8 seconds, add up to 6 extra copies. Cooldown and moderation apply. |

### Recursive trails

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Trail half-life | `wallTrailHalfLife` | `1.2` | 0.2–3 s; step 0.1 | Time for the previous image to fade to half its opacity. |
| Feedback rotation | `wallTrailTwist` | `8` | -40–40 °/s; step 1 | Rotate previous frames around the canvas center, in degrees per second. |
| Feedback zoom | `wallTrailZoom` | `-8` | -30–30 %; step 1 | Negative shrinks history inward; positive expands it outward, per second. |
| Trail opacity | `wallTrailOpacity` | `70` | 0–100 %; step 1 | Opacity of each new artwork impression, independent of the live head. |
| Trail density | `wallTrailDensity` | `20` | 5–30 /s; step 1 | Maximum artwork impressions per second. |
| Feedback resolution | `wallTrailResolution` | `50` | 25–100 %; step 5 | Percentage of canvas size, capped at 921600 pixels and 1280 per side. |
| Emote spin | `wallTrailSpin` | `0.6` | -2–2 rev/s; step 0.1 | Turns per second; negative spins in the opposite direction. |

## Chat (90 settings)

### Styling

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Chroma-key crisp edges | `chatCrispKey` | `0` | 0 / 1 | Use flat opaque or transparent chat fills, hard outlines, and no soft motion, shadows or edge feathers. Temporarily overrides material and paint styling; original settings are retained. |
| Colorway palette | `chatPalette` | `theme` | 169 manifest choices; use Studio picker | Apply Colorway colors to chat bubbles; viewer paints retain their own appearance. |
| Message background source | `messageBg` | `theme` | `theme`, `user-color`, `name-paint` | Theme uses the selected style pack; User color follows each chatter; Name paint reuses their sanitized Chatbus/7TV paint with safe fallbacks. |
| Name paint background blur | `messagePaintBlur` | `0` | 0–48 px; step 0.5 | Soften the 7TV paint inside the message bubble only. Text, badges, emotes, outlines and the scene behind the bubble remain sharp. Zero preserves the existing paint. |
| Message background opacity | `background` | `72` | 0–100 %; step 1 | Applies to theme, user-color, and name-paint bubble backgrounds. |
| Message outline | `messageOutline` | `0` | 0–8 px; step 0.5 | Outline thickness (0 disables). A 7TV paint colors the rounded outline with its gradients and layers, independently of bubble background; otherwise uses the selected background color. |
| Bubble corners | `radius` | `12` | 0–40 px; step 1 | Rounded versus square message backgrounds. |
| Exit edge fade style | `edgeFadeStyle` | `linear` | `linear`, `smooth`, `quick`, `linger`, `steps`, `cut` | Choose the spatial fade profile. Automatically follows the side older chat leaves from; separate from message exit animation. |
| Exit edge fade units | `edgeFadeUnit` | `percent` | `percent`, `pixels` | Relative distance adapts to canvas size; pixel distance stays fixed up to the size of the canvas. |
| Exit edge fade | `edgeFade` | `0` | 0–40 %; step 1 | Fade distance as a percentage of the canvas along the exit direction. Zero disables the mask. |
| Exit edge fade distance | `edgeFadePixels` | `120` | 0–1200 px; step 10 | Fixed fade distance in pixels. Zero disables the mask; a narrow canvas clamps the full distance. |
| Exit edge opacity | `edgeFadeOpacity` | `0` | 0–100 %; step 1 | How visible chat remains at the departing edge. Zero is transparent; 100 leaves all chat visible. |
| Exit edge fade hold | `edgeFadeHold` | `0` | 0–90 %; step 1 | Keep the edge opacity constant across this fraction of the fade distance before recovering to full opacity. |
| Exit edge fade steps | `edgeFadeSteps` | `4` | 2–12; step 1 | Number of discrete opacity bands in Terraced mode. |
| Exit edge texture | `edgeFadePattern` | `none` | `none`, `dither`, `grain`, `fringe` | Break up the departing edge with transparent pixels, scattered grain or a torn-paper contour. Combine with the fade profile, or set edge opacity to 100% for the texture alone. Requires a positive fade distance. |
| Exit edge texture scale | `edgeFadePatternSize` | `6` | 2–24 px; step 1 | Pattern spacing across the edge, in pixels. Pattern depth stretches with the fade distance. |

### Content

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Timestamp language | `chatTimestampLocale` | `system` | `system`, `en`, `es`, `ja`, `de`, `fr`, `pt-BR`, `ko` | Choose a language for system-format clock time and relative ages. Explicit 12/24-hour numeric formats remain unchanged. |
| Accessible live announcements | `chatAccessibleLiveRegions` | `0` | 0 / 1 | Optional polite screen-reader updates on companion browser pages. Samples accepted new chat at most once every two seconds; does not announce replay or Studio previews. |
| Display usernames | `names` | `1` | 0 / 1 | Names can be hidden for minimal chat. |
| Reply context | `replies` | `0` | 0 / 1 | Show a compact quoted parent message when the provider supplies it. No additional fetch. |
| Message traits | `messageTraits` | `0` | 0 / 1 | Mark first chats, highlighted messages and reward redemptions; italicize action messages. Only provider-supplied traits are shown. |
| Cheermote bit counts | `cheerBits` | `0` | 0 / 1 | Show the actual bit amount beside cheermote artwork. |
| Channel labels | `channelLabel` | `0` | 0 / 1 | Identify the originating chat room in multi-channel streams, using the provider-supplied channel name. |
| Timestamp format | `timestampFormat` | `locale` | `locale`, `24h`, `12h`, `seconds`, `relative` | Local clock time or a live relative age. Enable Timestamps to display it. |
| Timestamps | `timestamps` | `0` | 0 / 1 | Show the original message time. |
| Link display | `links` | `compact` | `compact`, `domain`, `hidden`, `full` | OBS viewers cannot click links. Compact shows the destination domain and short path without tracking query strings; Domain shows only the host; Hide shows a link marker; Full preserves every character. The actual URL stays in the DOM metadata. |
| Hide bot commands | `hideCommands` | `0` | 0 / 1 | Hide leading !commands from chat display. Authorized overlay triggers still run. |
| Hide emote-only messages | `hideEmoteOnly` | `0` | 0 / 1 | Hide messages containing only channel emotes and whitespace. Keep paid cheers, Unicode emoji, mentions and mixed text. |
| Emote artwork filter | `chatEmoteSafety` | `off` | `off`, `flagged`, `static-only` | Hide provider-tagged sexual, edgy or flashing emotes; Known static also hides animated or unknown-animation emotes, animated modifiers and inline media. Changing mode clears this view. Not a guarantee of safe imagery. |
| Ignored usernames | `chatIgnore` | empty | user-list | Comma-separated usernames whose messages should never appear. |
| Repeated messages | `repeat` | `off` | `off`, `count`, `refresh`, `bump` | Compress repeated messages visually, without filtering the source. Counter stays in place; Refresh renews lifetime; Bump renews lifetime and moves the existing row to newest. |
| Repeat matching | `repeatMatch` | `exact` | `exact`, `normalized`, `near` | Exact preserves capitalization. Normalized matches plain text case and spacing. Near additionally allows one edit in longer plain text. Emote and media identity remains exact. |
| Repeat participants | `repeatScope` | `sender` | `sender`, `channel` | Same sender or everyone in the same source. Different sources are never merged. |
| Repeat window | `repeatWindow` | `15` | 1–120 s; step 1 | Seconds of inactivity before a new repeat group begins. |
| Stack repeat usernames | `repeatNames` | `1` | 0 / 1 | For everyone-in-channel repeats, list additional distinct chatters beneath the shared message. |
| Additional username limit | `repeatNameLimit` | `4` | 1–50; step 1 | Maximum number of additional names under a repeated message. Remaining chatters appear as +N more. |
| Show repeat badge | `repeatCount` | `1` | 0 / 1 | Show an accent-tinted combo counter on the repeated bubble. It gains intensity at 5, 10 and 25 repeats and briefly pops on each increment (honors reduced motion). Additional chatters are shown separately. |

### Layout

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Broadcast safe area | `chatBroadcastSafe` | `off` | `off`, `action`, `title` | Inset the actual browser source content. Action-safe reserves 5% per edge; title-safe reserves 10%. Relative to this source, not the complete OBS scene. |
| Extra bottom clearance | `chatBottomClearance` | `0` | 0–30 %; step 1 | Additional percentage of the source height reserved for captions or player controls. Adjust to your actual scene; does not detect player chrome. |
| Username location | `nameplate` | `inline` | `inline`, `floating` | Inline keeps badges and username inside each bubble. Floating label places the same identity group across the bubble’s top border, like a field label; message text stays beneath it. |
| New line after username | `newLine` | `1` | 0 / 1 | On: badges and username above the message. Off: show badges, username and message together on the same flowing line. Only applies to Inline username location. |
| Chat layout | `layout` | `stack` | `stack`, `strip`, `spotlight`, `danmaku` | Stack is classic vertical chat; Horizontal Strip lines up messages across the bottom; Latest Only is a single-message lower third; Danmaku travels right to left in measured lanes. |
| Danmaku speed | `danmakuSpeed` | `1` | 0.5–4×; step 0.25 | Shared travel velocity. Only applies in Danmaku. |
| Message alignment | `align` | `left` | `left`, `center`, `right` | Place the whole message bubble at the left, center, or right edge of the chat canvas. Independent of the text inside it. |
| Max message width | `maxMessageWidth` | `0` | 0–1920 px; step 10 | Cap the width of each message bubble in pixels. Zero uses the existing layout limit. Longer chat wraps instead of reducing text size; Horizontal Strip wraps when a cap is set. |
| Uniform message width | `uniformMessageWidth` | `0` | 0 / 1 | Give every bubble the same width, using Max message width within the available canvas and layout limits. Set a positive maximum to activate; zero keeps natural sizing. |
| Text alignment | `textAlign` | `left` | `left`, `center`, `right` | Align the username and its badges together with the message text inside each bubble. Independent of the message bubble position. |
| Vertical anchor | `vertical` | `bottom` | `top`, `bottom` | Top: latest message appears at the top, pushing older ones down. Bottom: latest appears at the bottom, pushing older ones up. |
| Between-message gap | `spacing` | `8` | 0–40 px; step 1 | Space between complete chat rows. |
| Canvas padding | `padding` | `18` | 0–90 px; step 1 | Distance from screen edges. |

### Triggers

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Choreography group | `chatCueGroup` | `0` | 0–99; step 1 | 0 is off. Match group, profile name and live room across sources. Receive synchronized spotlight cues instead of local live trigger rules. |
| Commands and channel events | `chatTriggers` | empty | trigger-rules | One rule per line: !hype -> confetti @mods 6s or raid -> spotlight 8s. Stream transitions: stream-online -> pulse 5s. Reward-specific syntax: reward-redemption:REWARD-ID -> pulse 5s. Click Load examples for ready-made recipes. Optional clauses: cheer >= 500 -> confetti cd:20s sound:arcade 8s; commands accept @vip, @subs, @mods, @broadcaster or @any. Use chorus:5 for five distinct viewers sharing an emote. Use art:emotes with confetti/rain for actual message emote particles. Sound is opt-in; preview is silent. Temporary style:paper, style:phosphor or palette:Synthwave84 restore the latest base. |

### Capacity

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Readable message pace | `chatPacingRate` | `0` | 0–30 /s; step 1 | 0 is unlimited. Sample ordinary bursts at this rate (messages/sec), without buffering. Replies, channel mentions, highlighted/reward messages, paid cheers and moderator/broadcaster roles bypass pacing; other filters and capacity still apply. |
| Maximum chat messages | `max` | `40` | 1–300; step 1 | Oldest chat messages leave when the cap is reached. |
| Chat message lifetime | `ttl` | `15` | 1–600 s; step 1 | Seconds before chat expires a message. |

### Artwork

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Emoji artwork service | `emoji` | `system` | `system`, `noto`, `twemoji`, `openmoji` | System uses native emoji (Apple artwork on Apple devices). Google Noto, Twemoji and OpenMoji use hosted images; distinct from channel emotes. |
| Chat emote height | `size` | `48` | 12–180 px; step 1 | Height of emotes inside chat messages. |
| Jumbo emote reactions | `jumboEmotes` | `off` | `off`, `1.5x`, `2x` | Enlarge messages containing only 1–3 ordinary channel emotes. Mixed text and paid cheers keep their original size. |

### Badges

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Display badges | `badges` | `1` | 0 / 1 | Master switch for portraits, roles, gifts, and cosmetics. Platform icons have their own independent switch. |
| Platform icons | `platformBadges` | `1` | 0 / 1 | Small Twitch, Kick, YouTube, or TikTok icon beside each message. |
| Badge order | `badgeOrder` | `provider` | `provider`, `grouped` | Keep provider order or group portraits, roles, subscribers, gifts and cosmetics. Only presentation changes. |
| Pair FFZ bot with role | `ffzBotPair` | `0` | 0 / 1 | Group the original FFZ bot icon with a visible Twitch broadcaster, moderator or VIP badge without replacing either identity. |
| Platform color stripe | `platformStripe` | `0` | 0 / 1 | Show a slim color-and-pattern accent on the left edge: Twitch solid, Kick short marks, YouTube long dashes, TikTok twin lines. Independent of the platform icon. |
| Streamer profile pictures | `sourceBadges` | `1` | 0 / 1 | Channel-owner portrait identifying the source of each message. |
| Chatter profile pictures | `viewerBadges` | `1` | 0 / 1 | Individual Twitch viewer portraits when an image is available. |
| Role badges | `roleBadges` | `1` | 0 / 1 | Moderator, VIP, verified, broadcaster, and other non-subscription roles. |
| Subscriber badges | `subscriberBadges` | `1` | 0 / 1 | Channel subscriptions and founder milestones. |
| Gift badges | `gifterBadges` | `1` | 0 / 1 | Subscription gifter counts and milestones. |
| Cosmetic badges | `cosmeticBadges` | `1` | 0 / 1 | 7TV, BTTV, FFZ, Chatterino, and Kick collectible/level cosmetics. |

### Typography

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Message text size | `font` | `20` | 9–64 px; step 1 | Message lettering in pixels; the existing font setting and OBS source link remain compatible. |
| Adaptive text fit | `chatTextFit` | `off` | `off`, `shrink`, `grow`, `both` | Fit a card's natural lines within the available width, accounting for identity, padding and artwork. If shrinking cannot fit within the minimum, keep the original font and wrap normally. Preserves explicit line breaks. Disabled in Danmaku. |
| Minimum text scale | `chatFitMin` | `90` | 75–100%; step 1 | Smallest permitted shrink relative to Message text size. |
| Maximum text scale | `chatFitMax` | `110` | 100–125%; step 1 | Largest permitted growth relative to Message text size. |
| Username size | `usernameSize` | `0` | 0–64 px; step 1 | Set independently in pixels. Zero keeps usernames matched to message text size, preserving old presets. |
| Readable identity colors | `identityContrast` | `0` | 0 / 1 | Adjust solid username and mention colors to 4.5:1 against known opaque fills; use a contrasting edge on transparent, textured or floating labels. Keeps name paints unchanged. |
| Message text color source | `textColorSource` | `theme` | `theme`, `user-color`, `name-paint` | Theme keeps the style-pack color. User color follows the chatter; Name paint renders their safe 7TV paint colors/gradients with user-color fallback. Does not recolor usernames or emote images. |
| Theme frame | `chatFrame` | `original` | See [frame IDs](look-kits.md#theme-frame-ids) | Decorates theme-colored chat cards. Transparent, custom-colored and crisp-key cards retain their normal treatment. |
| Google Font | `gfont` | empty | Built-in or validated Google font | Search the full Google Fonts catalog. Only the selected font is downloaded for the chat source. |
| Fallback typeface | `family` | `system` | `system`, `rounded`, `mono`, `serif` | Used when no Google Font is chosen or while it loads. |
| Font weight | `fontWeight` | `400` | 400–700; step 100 | Regular 400 through bold 700. Requests the selected Google Font weight when available; otherwise uses the browser fallback. |
| Letter spacing | `letterSpacing` | `0` | 0–4 px; step 0.1 | Extra space between letters in pixels. Zero preserves the original spacing. |
| Line spacing | `lineHeight` | `1.45` | 1–2.5; step 0.05 | Vertical spacing within multiline messages. |
| Text outline | `stroke` | `0` | 0–4 px; step 0.5 | Increase readability over busy video. |
| Text shadow | `shadow` | `soft` | `none`, `soft`, `strong` | Choose a subtle or strong text shadow. |

### Animations

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Message entrance | `enter` | `rise` | `none`, `rise`, `slide`, `slide-right`, `drop`, `scale`, `pop`, `flip`, `drift`, `unfurl`, `soft-land`, `wave`, `twist`, `blur-focus`, `curtain-wipe`, `glitch-split`, `dissolve`, `split-flap`, `fold-collapse`, `iris-open`, `diagonal-reveal`, `rubber-stamp` | Compositor-only transforms and opacity; never animates row size. |
| Entrance duration | `enterMs` | `320` | 120–1200 ms; step 20 | How long each new message animates. |
| Message exit | `exit` | `fade` | `none`, `fade`, `slide-left`, `slide-right`, `sink`, `shrink`, `flip`, `float-away`, `tuck`, `wave`, `twist`, `spring`, `blur-out`, `curtain-close`, `glitch-split`, `dissolve`, `split-flap`, `fold-collapse`, `iris-close`, `diagonal-wipe`, `rubber-peel` | Natural lifetime expiry only; deleted chat is removed immediately. |
| Exit duration | `exitMs` | `260` | 100–1000 ms; step 20 | Keeps its normal layout slot during the exit; releases it afterward. |
| Deleted message effect | `deleteEffect` | `mixed` | `mixed`, `scribble`, `crumple`, `none` | Scribble or crumple the empty afterimage; original content is removed immediately. |
| Deletion duration | `deleteMs` | `350` | 120–700 ms; step 10 | Short animation on the content-free afterimage only. |
| Letter entrance | `letterEnter` | `none` | `none`, `fade`, `rise`, `pop`, `scramble`, `slide`, `drop`, `flip`, `twist`, `wave`, `spring`, `drift`, `soft-land`, `typewriter`, `split-flap`, `stagger-fade`, `blur-focus`, `curtain-wipe`, `glitch-split`, `dissolve`, `fold-collapse`, `gravity-drop`, `domino`, `elastic` | Optional staggered grapheme entrance within the message bubble. Both letter and message entrances can animate together. |
| Letter entrance duration | `letterEnterMs` | `320` | 120–1200 ms; step 20 | Duration per animated letter, independent of the whole-message entrance. Letters still stagger after one another. |
| Letter exit | `letterExit` | `none` | `none`, `fade`, `sink`, `scatter`, `slide`, `flip`, `shrink`, `twist`, `domino`, `elastic` | Optional staggered grapheme exit for natural expiry, not moderation deletion. |
| Smooth message movement | `smoothReflow` | `0` | 0 / 1 | Glide existing rows after insertions or removals. Batched once per frame, not layout animation. |
| Movement duration | `reflowMs` | `240` | 100–1000 ms; step 20 | Duration of existing-row movement when smooth movement is enabled. |

## Avatars (20 settings)

### Behavior

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Broadcast safe area | `avatarBroadcastSafe` | `off` | `off`, `action`, `title` | Inset the actual browser source content. Action-safe reserves 5% per edge; title-safe reserves 10%. Relative to this source, not the complete OBS scene. |
| Extra bottom clearance | `avatarBottomClearance` | `0` | 0–30 %; step 1 | Additional percentage of the source height reserved for captions or player controls. Adjust to your actual scene; does not detect player chrome. |
| Choreography group | `avatarCueGroup` | `0` | 0–99; step 1 | 0 is off. Match group, profile name and live room across sources. Celebrate with existing avatars when a matching Wall sends a cue. |
| Inactivity timeout | `avatarInactivityMinutes` | `0` | 0–60 min; step 1 | Minutes since the last accepted message before resting and walking off-screen. Zero keeps creatures indefinitely (until capacity or moderation removes them). |
| Social event celebrations | `avatarSocialCelebrations` | `0` | 0 / 1 | Existing creatures hop, wave and sparkle for raids, subscriptions, cheers and Hype Train starts/completions. Direct event animations replace coordinated event hops; active viewer commands take priority. |
| Viewer avatar commands | `avatarCommands` | `0` | 0 / 1 | Let viewers use !jump, !wave, !sleep, !dance, !greet @user and !species <name> (Mixed only). One accepted command per viewer every five seconds; no replay actions. |
| Creature species | `avatarSpecies` | `bunny` | `mixed`, `bunny`, `cat`, `frog`, `ghost`, `slime`, `robot` | Use a fixed procedural sprite or assign one of six species deterministically by viewer identity. Changing this does not reset movement. |
| Role accessories | `avatarRoleAccessories` | `0` | 0 / 1 | Crown for channel owner, shield for moderator, gem for VIP, scarf for subscriber or member. Uses normalized viewer roles or native badge IDs, not cosmetic badges. |
| Viewer chat colors | `avatarViewerColors` | `0` | 0 / 1 | Tint each creature with the viewer’s latest valid platform chat color. Missing colors use the original deterministic palette. |
| Expressive movement | `avatarExpressive` | `0` | 0 / 1 | Face the direction of travel, alternate footsteps, blink and close sleepy eyes. Names and thoughts stay readable. |
| Layered ground depth | `avatarLayeredDepth` | `0` | 0 / 1 | Stagger creatures across a narrow ground band and draw active speakers and jumping creatures in front. Does not change world movement. |
| Mini speech bubbles | `avatarSpeechBubbles` | `0` | 0 / 1 | Show short word-wrapped chat snippets for up to four simulated seconds. Emotes retain their thought bubbles; command and media messages are excluded. |
| Emote thought artwork | `avatarThoughtArtwork` | `0` | 0 / 1 | Show the actual base emote in thought bubbles. Text remains the fallback while loading or when artwork fails. |
| Activity | `avatarActivity` | `playful` | `calm`, `playful` | Playful characters explore, greet, rest and hop more often. Calm mode slows them down. |

### Population

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Colorway palette | `avatarPalette` | `theme` | 169 manifest choices; use Studio picker | Theme thought bubbles and viewer nameplates without replacing each viewer’s creature colors. |
| Maximum viewers | `avatarsMax` | `24` | 1–80; step 1 | Characters persist per viewer, with a bounded population. |
| Character size | `avatarSize` | `54` | 18–110 px; step 1 | Pixel creature scale in the browser source. |
| Viewer names | `avatarNames` | `1` | 0 / 1 | Draw the viewer name beneath each character. |

### Content

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Emote artwork filter | `avatarEmoteSafety` | `off` | `off`, `flagged`, `static-only` | Hide provider-tagged sexual, edgy or flashing emotes; Known static also hides animated or unknown-animation emotes, animated modifiers and inline media. Changing mode clears this view. Not a guarantee of safe imagery. |
| Ignored usernames | `avatarIgnore` | empty | user-list | Comma-separated usernames that should never create an avatar. |

## Events (66 settings)

### Presentation

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Chroma-key crisp edges | `eventCrispKey` | `0` | 0 / 1 | Use opaque flat alert and widget cards with hard outlines and no entrance/exit fades, even for per-alert appearance overrides. Timing and sounds are preserved. |
| Alert language | `eventLocale` | `en` | `en`, `es`, `ja`, `de`, `fr`, `pt-BR`, `ko` | Localized default alert wording and integer template fields. Provider names, money amounts, quotes and custom template text remain unchanged. |
| Accessible live announcements | `eventAccessibleLiveRegions` | `0` | 0 / 1 | Optional polite screen-reader updates for displayed alerts and engagement phase changes on companion browser pages. Does not announce every progress update or Studio previews. |
| Broadcast safe area | `eventBroadcastSafe` | `off` | `off`, `action`, `title` | Inset the actual browser source content. Action-safe reserves 5% per edge; title-safe reserves 10%. Relative to this source, not the complete OBS scene. |
| Extra bottom clearance | `eventBottomClearance` | `0` | 0–30 %; step 1 | Additional percentage of the source height reserved for captions or player controls. Adjust to your actual scene; does not detect player chrome. |
| Alert duration | `eventDuration` | `6` | 1–30 s; step 1 | Seconds before the next notification starts. |
| Alert text size | `eventFont` | `36` | 16–80 px; step 1 | Main notification text size in pixels. |
| Placement | `eventPosition` | `center` | `top`, `center`, `bottom` | Where notifications appear in the source. |
| Colorway palette | `eventPalette` | `theme` | 169 manifest choices; use Studio picker | Use actual Colorway theme roles on Soft alerts and widgets. Material-specific styles retain their own colors. |
| Appearance | `eventStyle` | `soft` | `soft`, `paper`, `minimal`, `chat-paper`, `phosphor`, `cut-paper`, `ink-wash`, `holo-foil`, `editorial-print` | Background and typography treatment. Editorial Print selects a ticket, newspaper or postal letter for subscriptions, raids and gifts. |
| Accent | `eventAccent` | `theme` | `theme`, `mint`, `amber`, `rose`, `violet`, `monochrome` | Heading, rim and glow color, independent of the appearance and event type. |
| Typeface | `eventFamily` | `system` | `system`, `rounded`, `mono`, `serif` | Font family for both the heading and message, independent of text size. |
| Entrance | `eventMotion` | `rise` | 30 manifest choices; use Studio picker | Optional one-shot arrival; no continuous animation loops. |
| Entrance duration | `eventMotionMs` | `340` | 100–1500 ms; step 20 | How long each alert takes to arrive. None skips the entrance. |
| Exit | `eventExit` | `fade` | 28 manifest choices; use Studio picker | Animate out after each alert expires, even with nothing queued. |
| Exit duration | `eventExitMs` | `300` | 100–1500 ms; step 20 | Time to animate away before the next alert. |
| Alert text templates | `eventTemplates` | empty | event-templates | One rule per line: raid title = Welcome, {viewer}! or raid message = {viewer} brought {count} viewers. Fields: viewer, channel, platform, count, bits, amount, currency, tier, reward, cost, target, direction, duration, months, streak, kicks, gift, notifications (merged alerts). Missing values fall back to the original wording. |
| Session milestone counters | `sessionMilestones` | `0` | 0 / 1 | Observed live subscription notices, reported gifts, Bits, raids and reported raid viewers since enabled. Session-local; excludes replay and ambiguous batches. |
| Compact persistent banners | `widgetCompact` | `0` | 0 / 1 | Render goals, charity, stream status and pins as single-line banners. Long text can be visually shortened; polls and predictions retain their full layout. |
| Dim persistent banners after | `widgetDimAfter` | `0` | 0–120 s; step 5 | Zero disables dimming. Quiet goals, charity, stream status and pins fade to 65% opacity after 5–120 seconds; substantive updates restore full visibility. Crisp-key mode suppresses dimming. |
| Widget countdowns | `widgetCountdown` | `0` | 0 / 1 | Show remaining time for polls, open predictions and Hype Trains when expiry is known, and display lease time for pinned messages. |
| Theme frame | `eventFrame` | `original` | See [frame IDs](look-kits.md#theme-frame-ids) | Decorates Soft alerts and widgets. Dedicated materials and crisp-key take precedence. |
| Persistent widget appearance | `widgetStyle` | `soft` | `soft`, `paper`, `minimal`, `chat-paper`, `phosphor`, `cut-paper`, `ink-wash`, `holo-foil` | Apply the same local Chat and Wall material packs to Hype Train, poll, prediction and goal cards, independently of alerts. |
| Persistent widget entrance | `widgetMotion` | `none` | 30 manifest choices; use Studio picker | One-shot animation for newly displayed widgets. |
| Widget entrance duration | `widgetMotionMs` | `340` | 100–1500 ms; step 20 | Time for the selected entrance. |
| Persistent widget completion exit | `widgetExit` | `none` | 28 manifest choices; use Studio picker | One-shot exit at the end of the five-second completion hold. |
| Widget exit duration | `widgetExitMs` | `300` | 100–1500 ms; step 20 | Time for the selected completion exit. |
| Stream status widget | `streamStatus` | `0` | 0 / 1 | Show the last reported live/offline state for connected Kick and Twitch sources. |
| Pinned message widget | `pinnedMessage` | `0` | 0 / 1 | Show native Kick pins and authorized Twitch pin observations in the persistent widget lane. Twitch requires broadcaster sign-in with pin-read permission. |
| Local moderator pin commands | `localPins` | `0` | 0 / 1 | With the pinned message widget enabled, accept live staff !pin text / !unpin commands. Local five-minute pins never replace native pins. |
| Poll widget | `poll` | `0` | 0 / 1 | Display Twitch, Kick and official YouTube poll choices and reported vote totals. |
| Prediction widget | `prediction` | `0` | 0 / 1 | Display Channel Points stakes, participants, lock and result. |
| Charity campaign widget | `charity` | `0` | 0 / 1 | Show campaign progress in the original currency; stays visible until the campaign stops. |
| Creator goal widget | `goal` | `0` | 0 / 1 | Display progress and actual goal completion. |
| Engagement widget placement | `engagementPosition` | `bottom` | `top`, `bottom` | Independent placement for polls, predictions, goals and charity campaigns. |
| Hype Train widget | `hypeTrain` | `0` | 0 / 1 | Persistent progress by Twitch channel; updates in place and disappears at expiry or after completion. Requires broadcaster events. |
| Hype Train placement | `hypePosition` | `top` | `top`, `bottom` | Independent of alert placement. |
| Alert duration indicator | `eventProgress` | `0` | 0 / 1 | Show a thin countdown line for the remaining display time. Pauses with the queue and disappears during exit. Off by default. |
| Inline quote and pin artwork | `eventInlineArtwork` | `0` | 0 / 1 | Render explicitly supplied emotes in quotes and pins; hide known flagged artwork. Text-only messages remain text or use the selected Unicode artwork service. |
| Event emoji artwork service | `eventEmoji` | `system` | `system`, `noto`, `twemoji`, `openmoji` | Used only when inline artwork is enabled. Hosted Unicode artwork falls back to native glyphs. |
| Viewer message quote | `eventQuote` | `0` | 0 / 1 | Display a short excerpt of the actual event message when supplied by Chatbus. Off by default. |
| Alert chime | `eventSound` | `off` | `off`, `auto`, `bell`, `pluck`, `arcade`, `soft`, `marimba`, `glass-chord`, `lo-fi`, `fanfare`, `sparkle` | Locally synthesized notification sound. Auto selects a cue by event type. Off is silent. Preview audio only plays when you click Audition. |
| Alert audio volume | `eventVolume` | `35` | 0–100 %; step 1 | Volume shared across every alert type, including overrides. Zero mutes chimes and speech. |
| Local speech readout | `eventSpeech` | `0` | 0 / 1 | Speak the canonical summary of qualifying cheers, donations and channel rewards instead of their chime. Local voices only; no viewer quote or custom template text. Preview stays silent. |
| Local speech voice | `eventSpeechVoice` | empty | Device-local voice URI; empty = automatic | Choose a device-local voice. Automatic uses a local voice matching the alert language. Missing voices fall back to the configured chime, never remote speech. |
| Speech rate | `eventSpeechRate` | `1` | 0.75–1.5 ×; step 0.05 | Rate for future alert speech. |
| Type and tier overrides | `overrides` | empty | overrides | Layer appearance, motion and chime settings over the base Events settings for one event type, or for one provider tier such as Twitch 3, Prime, or a YouTube member level. Optional minimum bits, raid viewers, gifts or Kicks and per-alert dwell. Highest qualifying threshold wins within its tier scope; later rules win ties. |

### Triggers

| Setting | URL parameter | Default | Values / range | Behavior |
| --- | --- | --- | --- | --- |
| Shoutouts | `eventShoutouts` | `0` | 0 / 1 | Show incoming and outgoing Twitch shoutouts. Requires broadcaster authorization. |
| Ad break starts | `eventAdBreaks` | `0` | 0 / 1 | Show the reported start and duration, not a guarantee of what every viewer sees. Requires broadcaster authorization. |
| Charity donations | `charityDonations` | `1` | 0 / 1 | Show Twitch charity donations independently of ordinary donations. |
| Automatic rewards | `automaticRewards` | `1` | 0 / 1 | Show automatic Channel Points rewards when channel reward alerts are enabled. |
| Power-ups | `powerUps` | `1` | 0 / 1 | Show built-in paid and custom Twitch Power-ups when channel reward alerts are enabled. |
| Channel point rewards | `eventRewards` | `1` | 0 / 1 | Show provider-delivered channel reward redemptions. |
| Minimum Bits for speech | `eventSpeechMinBits` | `500` | 1–10000  bits; step 1 | Only cheers with an explicit amount at or above this threshold are spoken. |
| Choreography group | `eventCueGroup` | `0` | 0–99; step 1 | 0 is off. Match group, profile name and live room across sources. Show synchronized pulse cues; command and chorus cues can use the configured alert chime when idle. |
| Prioritize milestone alerts | `eventPriority` | `0` | 0 / 1 | Raids, subscriptions, gifts and donations jump ahead of queued ordinary alerts, never interrupting the current card. Under pressure, ordinary alerts are discarded before milestones. |
| Suppress repeat follows | `eventDedupeFollows` | `0` | 0 / 1 | Remember up to 1,024 recently admitted identified followers per source session. Repeated follows from the same account and room do not create another alert. |
| Inter-alert quiet gap | `eventGapMs` | `0` | 0–1000 ms; step 100 | Zero is off; positive values use at least 300ms. Starts after the outgoing card is gone. Explicit replay can bypass the gap. |
| Waiting alert merge window | `eventCoalesceMs` | `0` | 0–5000 ms; step 250 | 0 is off. Merge consecutive waiting follow, cheer and gift notifications within this fixed window (ms). Active alerts are never interrupted. Gift summaries report the largest known batch, not a potentially duplicated total. |
| Maximum waiting alerts | `eventMaxQueued` | `8` | 1–24; step 1 | Bound the waiting queue separately from the active alert. Oldest waiting alerts are dropped first within their priority group. |
| Minimum cheer bits | `eventMinCheerBits` | `0` | 0–10000  bits; step 1 | Zero allows all cheers. A positive minimum requires a known provider-supplied amount. |
| Minimum raid viewers | `eventMinRaidViewers` | `0` | 0–1000; step 1 | Zero allows all raids. Positive minimums require a known viewer count. |
| Minimum gift subscriptions | `eventMinGiftCount` | `0` | 0–100; step 1 | Zero allows all gift-subscription alerts. Positive minimums require a known gift count; donations are unaffected. |
| Subscriptions and gifts | `eventSubs` | `1` | 0 / 1 | New subscriptions and gift events when Chatbus receives them. |
| New follows | `eventFollows` | `1` | 0 / 1 | Requires Twitch authorization; anonymous chat alone cannot report follows. |
| Raids | `eventRaids` | `1` | 0 / 1 | Incoming raid signals from Chatbus. |
| Cheers and donations | `eventCheers` | `1` | 0 / 1 | Show cheers, Kicks gifts and donation events that Chatbus actually delivers. |
