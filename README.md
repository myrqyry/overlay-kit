# overlay-kit

**Make chat part of the scene.**

A browser-first overlay studio for streamers who want their chat and emotes to look like part of their stream, rather than a generic widget.

Mix supported live chat sources, design independent Emote Wall, Chat, Avatars and Events overlays, and use them as browser sources in OBS. [Open the hosted editor](https://myrqyry.github.io/overlay-kit/) for public Twitch and Kick without installing anything; see platform support below for YouTube and TikTok.

![Emote Wall editor with floating emotes and emoji](docs/media/emote-wall.webp)

*Actual Overlay Kit preview with synthetic sample messages and bundled artwork. No live account needed to experiment.*

[Emote Wall](#emote-wall) · [Chat](#chat) · [Avatars](#avatars) · [Events](#events) · [Get started](#get-started) · [Documentation](#documentation)

## Emote Wall

Turn chat activity into a moving layer of emotes, with separate controls for how artwork looks, moves, enters and leaves.

- Float, bounce, orbit, sway, flutter, burst or collide; tune speed, size, density and lifetime.
- **Physical depth motion:** Gravity & bounce, Fling & stick toward or away from the viewer, or Custom depth motion with independent Straight/Corkscrew trajectory, Toward/Away direction, Rigid/Rubber motion material and Stick/Bounce impact. The custom starting combination is Corkscrew, Toward, Rubber, Stick at 1× speed. Artwork styling stays independent.
- **Recursive trails:** flying, spinning emotes leave winding feedback trails made from their actual images. Choose the field in Movement and tune its dedicated controls; no additional OBS plugin needed.
- Mix independent materials, color treatments and edge finishes: cut paper, ink wash, holo foil and more.
- Render stacked and zero-width emotes, supported FFZ modifiers, native platform emotes and optional Unicode emoji.
- React to shared emotes with Emote Chorus, or map chat commands and supported channel events to temporary effects.
- Optionally show Twitch subscriber GIFs.

See [wall materials](docs/wall-materials.md), [motion](docs/motion.md), [recursive trails](docs/wall-recursion.md) and [overlay triggers](docs/overlay-triggers.md).

## Chat

Design a chat overlay around your own typography, layout and visual style.

![Chat editor showing customized message styling](docs/media/chat-styled.webp)

- Vertical stack, horizontal strip, latest-message-only and Danmaku layouts, with independent message and text alignment. Danmaku sends chat across the source from right to left in measured lanes at an adjustable speed (0.5–4×).
- Flexible message widths, floating nameplates, fonts, spacing, opacity and edge fades.
- Native and third-party emotes, badges, 7TV name paints and supported viewer/source portraits. Optional grouped badge order, platform-colored message stripes and FFZ bot/role pairing (Chat → Badges).
- Native Twitch gigantified emotes retain their provider designation in Chat, independently of the optional jumbo-emote setting. Their height is four times the configured base size, capped at 240 px.
- Name-paint backgrounds and outlines, configurable color palettes, message and letter animations.
- Optional repeat-message grouping with wrapping, color-tinted +username chips, adjustable from 1–50 additional chatters, compact links and source-scoped moderation.

To enable Danmaku, choose **Chat → Layout → Danmaku**. It respects the
source dimensions, safe-area margins, message width and between-message gap.
Vertical anchor determines whether lanes fill from the top or bottom.
Messages wait for a clear lane; the existing chat capacity and lifetime
still apply, so busy queues can expire or be evicted. At 1× a message
crosses a typical source in about eight seconds (small sources use a
minimum travel velocity). Edge fade follows the left exit edge. Full-row
entrance/exit transforms and stack reflow are suppressed in Danmaku;
letter effects may finish while a row is queued. Reduced motion uses
stationary timed lanes. Exceptionally tall cards may be clipped to fit.
Switching layout preserves the remaining chat rows and their styling.

<details>
<summary>See the standard chat layout</summary>

![Standard chat layout with platform badges, emotes and painted names](docs/media/chat.webp)

</details>

## Avatars

Give each viewer a small procedural creature that responds to their chat activity.

- Choose Bunny, Cat, Frog, Ghost, Slime, Robot or deterministic Mixed species; optional role accessories and viewer colors.
- Opt into expressive walking, blinking, emote thought artwork, mini speech bubbles and layered ground depth with active-speaker foregrounding.
- Enable bounded viewer actions: `!jump`, `!wave`, `!sleep`, `!dance`, `!greet @user` and `!species <name>` (Mixed only). Social celebrations and inactivity departures are optional.
- Custom hosts can register trusted local canvas or sprite-sheet mascots through the public API; the stock editor does not upload or execute arbitrary mascot code.

### Portable PSD2Live character source

Open the character-player icon in the Control Room, or
`vendor/psd2live-player/player.html` on the same local host. Select a
trusted local .p2lrt model to preview the actual authored character.
For an OBS Browser Source with no controls, use a model explicitly served
by your local overlay host, for example
`http://127.0.0.1:PORT/vendor/psd2live-player/player.html?model=./my-character.p2lrt&motion=Idle&clean=1`.
Place the private model beside the player in your **local served output**,
not in a public repository. Set OBS Width and Height to the intended
canvas size. Optional expression and motion names must exist in the rig.
The local file picker is temporary; a clean source URL requires the
same-origin model URL. No model is included or uploaded. This is a
standalone transparent character source, not yet connected to chat events
or per-viewer creature behavior. See [portable character player](docs/psd2live-player.md).

See [avatar behavior and extension guides](docs/index.md#avatars). Avatar state is session-local; moderation removes matching content or creatures immediately.

## Events

Design alert cards and independent persistent widgets for the social events your selected providers actually report.

- Per-kind, tier and numeric threshold overrides; custom templates, quote artwork, language, materials, entrance/exit and per-alert dwell.
- Bounded waiting queue, milestone priority, optional follow deduplication, compatible waiting-alert summaries and quiet gaps.
- Nine synthesized chime families, optional local speech, preview audition and selective replay of up to 25 previously presented alerts.
- Hype Trains, polls, predictions, goals, charity, pins, stream status and observed session milestones; optional countdowns and compact/dimming banners for supported widgets.

See [Events guides](docs/index.md#events). Richer Twitch events require the appropriate read-only broadcaster authorization; provider capabilities vary. New creative controls default off unless documented otherwise.

## Get started

For public Twitch or Kick, open the [browser-only editor](https://myrqyry.github.io/overlay-kit/), choose a source above the settings search, and copy the selected workspace’s browser-source link into OBS. No local server is required. Adding a channel in the browser-only editor
configures the output URLs and exports without opening a chat connection.
Enable **Live chat preview** when you want actual messages in the editor;
the generated browser source connects independently of the preview switch.

### Native Chatterino event source

With Chatterino12 installed, open the dock gear or **Tools → Chatterino12 Settings** in OBS.
Choose the open Twitch, Kick, YouTube or TikTok rooms to share, enable the read-only local
overlay stream and **Allow Overlay Kit automatic discovery for shared channels**,
keep port 5220, then OK. Enable **Show shared channel names in Overlay Kit**
if you want the Studio to list your explicitly shared rooms. The Studio detects
the native service on load and window focus; Chatterino-specific options stay
hidden when the service is not detected. Add a shared channel from the picker
or enter its name manually. Leave **Chat feed → Automatic** selected. The ordinary browser-source URL
discovers the authorized local stream. No token needs to appear in that URL.
Grant the browser's local-network permission if requested.

**Chatbus** bypasses discovery; **Chatterino** requires an authorized native feed without direct fallback. **Automatic** prefers the native feed and falls back to direct chat where that platform and host support it. Browser-only TikTok and YouTube handles/channel IDs require the native reader; YouTube video IDs can use the direct Data API path in Automatic mode. See [native public chat feeds](docs/native-public-chat.md). Reconnect or refresh to retry native
selection after fallback. When Chatterino is detected, each live channel chip
identifies its current feed as Chatterino or Chatbus. The local stream status
is not provider health.
The explicit token-bearing editor link remains supported for custom ports;
keep that link private.

For a local HTML download, select **Pair downloaded HTML** before downloading
to include per-channel read-only grants. Select the resulting file in OBS
Browser Source → Local File. Without pairing, the file remains a standalone
Chatbus snapshot (Chatterino-only requires pairing). Keep paired files private,
and rotate the bridge token to revoke them. No account credentials are exported.
See [portable HTML](docs/portable-html.md) for details.

### Local relay

The local relay requires **Node.js 24** and **pnpm 11**. No Docker, separate Chatbus checkout or registry token is required.

Clone or download this repository, open a terminal in its folder, then run:

```sh
pnpm install --frozen-lockfile
pnpm live
```

Open [http://127.0.0.1:5219](http://127.0.0.1:5219/).

1. Select **Emote Wall**, **Chat**, **Avatars** or **Events** in the control room.
2. Use **Send emote + message** or **Send sample burst** to experiment without connecting a live channel.
3. Choose a platform in the live-source field above the settings search in the left sidebar, enter your channel or YouTube live video ID/URL, and click the link icon or press Enter. Repeat to add another source.
4. Customize the overlay. Hover its workspace tab (or focus it and press Down) and click the **Copy link** icon inside the tab.
5. In OBS, add a **Browser Source**, paste the copied URL and set the width and height to suit your layout.

The local relay must remain running; the control room itself can be closed. Local and hosted relays check each socket's buffered output plus the next UTF-8 packet against a 1 MiB budget, including initial replay and heartbeat packets. A stalled or oversized-packet consumer disconnects independently; other consumers keep their shared upstream. Reconnection uses the existing browser transport, not a lossless replay guarantee. Ordinary browser-source pages start empty until chat arrives. Studio sample and simulator controls target only enabled ready preview frames. The lower-level same-origin bridge is not an authenticated live transport.

### Experimental native OBS chat source (Linux)

The development checkout also contains **Blitz Native Chat (experimental)**,
an optional native input that reads the existing local relay using a supervised
renderer process. It has native port, source-scope, size, layout and opacity controls, optional bounded static PNG/WebP artwork, shared artwork filtering, bounded rolling chat presentation, connection status, retained
GPU rendering and CPU fallback after tested worker failures. It is not the
native Chatterino feed described above, and is not required for normal Browser
Source use.

The current prototype has a bounded chat layout (four rows by default) with limited artwork and no
full Studio presentation parity. It remains explicitly opt-in and is qualified
only in isolated Linux OBS hosts and a disposable OBS GUI profile; no public
binary or ordinary-installation support is available. See the
[native chat guide](docs/native-chat-source.md) for the build, test and safety
boundaries. Use Browser Source for normal streaming.

### Preview without live connections

```sh
pnpm dev:vite
```

Open the address printed in the terminal. This starts the editor and synthetic previews without the local Chatbus relay. Visual sliders update ready preview frames during dragging, with at most one queued update per animation frame; settings and OBS source links are saved on commit. Capacity, lifetime and animation timing controls apply on commit to avoid transient evictions and animation resets. The canvas toolbar offers per-overlay fixed pixel dimensions and transparency, dark, light, busy and green-screen test backdrops. Fixed canvases render at the chosen viewport dimensions and fit the available panel without stretching. These are local preview settings; set the corresponding Width and Height manually in OBS Browser Source properties. Backdrops are never included in the source URL or actual overlay. Undo/redo in the canvas toolbar (Ctrl+Z / Ctrl+Shift+Z or Ctrl+Y) retains up to 50 named committed appearance/settings actions per overlay for the current editor session. Consecutive commits of the same slider within 400 ms coalesce into one undo step; pauses, other controls, tab switches and history navigation end the group. Drag previews still commit only on change. Undo and redo tooltips identify the next action. Full backup import begins a new history; canvas dimensions and preset-library changes are separate. The inspector Traffic simulator generates bounded local fixture streams at 5, 25 or 80 messages per second for up to 60 seconds, directly into enabled ready chat, wall and avatar previews. Its counter reports generated messages, not delivery acknowledgements. It stops when the editor becomes hidden or closes. Simulated traffic and explicit sample/burst buttons are scoped to enabled ready Studio previews, never broadcast to ordinary source pages. Chat Content offers opt-in Hide bot commands and Hide emote-only messages; authorized trigger commands still execute before display filtering, and paid cheers, Unicode emoji and mixed text remain visible. Wall Capacity offers total emotes and identical base emotes per message (0 unlimited; 1–20). These limits include message-derived GIF and Unicode artwork when enabled; the optional multi-viewer chorus has its own independent bounded effect budget. Changes affect new arrivals, not already displayed content. Existing URLs retain their original behavior. Optional Chat Content controls expose provider-supplied reply context, first-chat/highlight/reward badges, italic action messages and cheermote bit counts. They can be toggled on existing rows without replacing animated text or artwork. The Test chat metadata button injects a local fixture into the Chat preview only. These controls default off; action messages remain distinct from ordinary repeat groups. No extra provider lookup is required. Readable identity colors (Chat Typography, off by default) adjusts solid usernames and known mention colors to a 4.5:1 contrast target against known opaque uniform fills. Transparent, textured and floating labels retain original colors with a contrasting edge; provider name paints are left untouched. The underlying OBS scene is unknown, so an edge is a readability aid rather than a guaranteed contrast ratio. Username, mention, message, compact-link and timestamp direction are isolated for mixed-script chat. Chat Content also offers optional channel labels and timestamp formats (system locale, 12-hour, 24-hour, seconds, or live relative age). Jumbo emote reactions in Chat Artwork enlarge only one to three ordinary channel emotes at 1.5× or 2×; mixed text and paid cheers retain their regular size. All three controls update existing rows without replacing message artwork.

### Development

```sh
pnpm dev
pnpm test
pnpm typecheck
pnpm build
```

The development host defaults to port 5173. The standalone host defaults to 5219 and binds to loopback. See the [technical reference](TECHNICAL.md) for alternate ports, OAuth setup, hosted deployment and architecture.

## Browser-only hosting

The public source supports a free static GitHub Pages build. Browser mode uses
the pinned Chatbus browser entrypoint and connects directly to Twitch IRC and Kick Pusher,
with existing emote, badge and cosmetic enrichment where provider APIs permit.
The editor and independently opened OBS source pages do not need our server.

```sh
pnpm build:pages
```

Deploy only `dist-pages/`. The build uses relative project-site assets.
Twitch and Kick public chat connect directly. Kick uses the public Pusher
transport descriptor refreshed by Chatbus's GitHub Pages publisher; its
Centrifugo negotiation remains Node-only because of CORS. YouTube has an
optional official Data API browser preview; its anonymous web reader and
TikTok still require the local `pnpm live` editor. No browser security
checks are bypassed. Provider availability can change.

### Download a local HTML overlay

In either production editor, hover an overlay workspace tab (or focus it
and press Down) and click the **HTML file** icon instead of Copy link. This exports
the selected overlay's current settings and public Twitch/Kick sources as
a single portable HTML document. In OBS Browser Source, select **Local
File** and browse to the downloaded file. No editor, Node process,
companion installation or local server needs to stay open.

The file is a snapshot; export again after changing appearance or channels.
It includes its own rendering code, styles and license notices. Live chat
and remote provider artwork, emotes, optional Google Fonts and cosmetics
still require internet access. It uses independent direct connections
rather than shared workers and excludes credentials, authenticated
events, private local Kick artwork, and dynamic source profiles.
YouTube and TikTok selections are rejected with a message instead of
silently removing them. No-source exports stay empty. Live chat delivery
was verified for Twitch and Kick in Chromium and Linux OBS 32.2.0
Local File mode (isolated software-rendered CEF); other platforms and
hardware-accelerated CEF have not been qualified. The editor download
is available in production builds, not the Vite-only development server.
**Composite → Download Stage HTML** exports the entire enabled stage as one local HTML source, with shared transport per room and isolated choreography. Choose Local File in OBS and use the indicated canvas dimensions. The downloaded stage is a snapshot, not a live synchronization target.

See [portable HTML export](docs/portable-html.md).

### Hybrid hosted deployment

The normal Vercel build serves the same frontend and connects Twitch and
Kick directly from the user's browser. YouTube and TikTok retain the
same-origin hosted relay, including anonymous YouTube. All enabled editor
previews share one normalized chat connection per selected channel rather
than opening their own provider connections, badge catalogs and cosmetic
lookups. Standalone OBS sources remain independent. Local self-hosted mode
keeps its existing relay and OAuth behavior. GitHub Pages remains available
for entirely static hosting.

### Emote image fallback on GitHub Pages

Emote artwork normally loads directly from its provider. On the shared
myrqyry GitHub Pages origin, an approved image that fails to load is retried
once through the existing restricted Sketchy Chat image endpoint, using
the pinned Chatbus URL policy. Local, portable HTML and other hosted
origins keep direct image loading. The fallback is best-effort.

### Shared public chat on GitHub Pages

Twitch and Kick browser sources on GitHub Pages automatically share one
transport and enrichment pipeline per channel when SharedWorker is
available and the sources use the same origin and browser profile.
No URL changes, additional application, or relay startup are necessary.
Closing one source does not close the connection while another subscriber
remains. If the worker cannot start or stops responding, the source falls
back to its independent direct connection.

For troubleshooting, append `&sharedChat=0` to a source URL (or
`?sharedChat=0` if it has no query). This disables sharing for that page.
Normal hosted/Vercel mode keeps sharing opt-in with `sharedChat=1`;
the local relay is unchanged. Late subscribers
receive current observed widgets and observed Kick reward definitions without replaying old alerts or chat.
The Linux OBS 32.2 CEF software-rendered smoke passed; other OBS platforms
and hardware-accelerated CEF are not yet qualified. See
`docs/shared-browser-chat.md`.

### Optional Twitch broadcaster authorization (development)

A configured Pages build can authorize your own Twitch channel in Accounts,
then use the existing ordinary overlay URLs for authenticated EventSub chat
and eligible broadcaster events. No relay or separate installation is
needed. This is not enabled in the current public deployment.

To enable a test build, register a dedicated Twitch application and set the
public client ID using `VITE_TWITCH_PUBLIC_CLIENT_ID` (Pages CI reads the
repository variable `TWITCH_PUBLIC_CLIENT_ID`). Register the exact redirect
URI `https://myrqyry.github.io/overlay-kit/twitch-setup.html` for that origin,
or the corresponding setup URL for your test origin. Never provide a client
secret to the browser build. Unconfigured builds hide sign-in and reject
authenticated worker ports.

The setup page requests read-only permissions and validates the OAuth
callback and identity. It explicitly stores the short-lived access token
in that browser profile so independent sources can join a shared session.
Storage is origin-wide, not isolated by repository path: all scripts on the
same GitHub Pages origin can access it. Review that trust boundary before
enabling public sign-in; a dedicated origin is preferable. No token is
included in overlay URLs or exported HTML. Sign out removes the local grant
and requests Twitch revocation, reporting if remote revocation is not
confirmed. Implicit grant has no refresh token; reauthorization is required
after expiry. Separate OBS profiles require their own authorization. The
setup redirect, shared authenticated connection and sign-out have passed
fixture testing in isolated Linux OBS 32.2.0 software-rendered CEF. Actual
Twitch sign-in, live delivery, restart persistence and other OSs remain
unverified.

### Optional YouTube browser preview (API key required)

In Google Cloud, enable YouTube Data API v3 and create a dedicated API key
restricted to that API and the website `https://myrqyry.github.io/*`.
In the Pages editor, open Accounts → YouTube and save the restricted key,
then add the live video URL or ID. The key is stored only on explicit request
in that browser profile and is sent to Google in an API header, not in
overlay URLs, presets, exports, or our servers. It is browser-visible; never
enter unrestricted keys, OAuth tokens or client secrets.

OBS may have its own browser profile: temporarily load
[youtube-setup.html](https://myrqyry.github.io/overlay-kit/youtube-setup.html)
in the hidden source, use Interact to save the key, then restore its normal
overlay URL. Forgetting the key stops active YouTube readers in that profile.
The editor shares one reader per selected video among its previews.
Independent browser sources consume their own API quota by default.
Experimental Pages-only sharing can be enabled once per browser profile
with the checkbox in Accounts → YouTube or youtube-setup.html. Existing
ordinary source URLs then share a polling cursor for the same video and
restricted key. The previous per-document `sharedYouTube=1` override
still works; `sharedYouTube=0` or `sharedChat=0` explicitly opts out.
Turning the checkbox off restores ordinary direct polling on URLs without
an explicit override. Key handling and Google header-only requests are unchanged.
Polling remains no faster than ten seconds or Google's requested interval.
Quota and API restrictions apply. Use the local relay if you need anonymous public YouTube chat.
The browser integration is fixture-tested in Chromium and native Linux OBS
32.2.0 (software-rendered CEF). Saving the key through the setup controls,
navigating back to an overlay, sharing one reader across two sources, and
forgetting the key have been verified in that isolated OBS profile. Real
Google restricted-key acceptance, storage across OBS restarts, hardware CEF
and other operating systems remain unverified.


## Platform support

Overlay Kit combines sources in one normalized chat stream. Provider capabilities differ; connecting successfully does not imply full moderation, badge or channel-event coverage.

| Platform | Connection | Notes |
| --- | --- | --- |
| Twitch | Anonymous IRC; optional local authenticated EventSub | Native emotes and supported cosmetics; richer events depend on authorization. |
| Kick | Public web realtime | Native emotes and supported badges; unofficial transport, not the official chat API. |
| YouTube | Official Live Chat API with server credentials or optional browser key; Node public reader | Public reader uses undocumented endpoints and has reduced event coverage. |
| TikTok | Optional server-side public LIVE connector | Unofficial signing service; native TikTok emote and badge art is not implemented. |

BTTV, FFZ, 7TV and Chatterino cosmetics are resolved through Chatbus where available. Chatterino badges use the public Twitch-ID membership catalog, fetched once per runtime cache window, and load artwork directly from provider URLs. Some badge/identity lookups use third-party services. Unofficial providers may change or become unavailable; failures should not be mistaken for successful connections.

## Optional artwork

Overlay Kit loads native badge image URLs directly. On a Kick connection its shared Chatbus badge catalog also attempts to acquire the original moderator, verified, Gift1 and Gift25 SVG artwork from Kick’s publicly delivered website assets, without bundling the graphics or executing downloaded scripts. This undocumented best-effort lookup runs in the background and falls back to text if unavailable. Browser-direct sources use a narrow runtime endpoint on the existing Vercel service because Kick’s website assets do not permit cross-origin reads. No Kick role or logo artwork is bundled. If you prefer to have authorized personal artwork available as an offline fallback, install it with:

```sh
pnpm art:install "/path/to/your/png-folder"
pnpm live
```

See [optional Kick artwork](docs/kick-badges.md#optional-personal-artwork) for accepted filenames and details. Your local artwork is ignored by Git and is only included in your own build. For a distributable build, use a clean checkout without personal artwork.

## Control room

Each overlay has independent settings and a dedicated browser-source URL. The compact header aligns the title with the settings sidebar, leaving more canvas space. Connection controls and per-source readiness chips sit directly above the sticky settings search; click a chip to reconnect or disconnect that source. On phones, open Settings to manage connections and return to Preview for the canvas. Preview changes, save presets, compare views and export/import settings without restarting the entire overlay.

All four workspaces are independent. Composite preview stacks enabled overlays on one 1280 × 720 scene backdrop, including an optional local image, without adding provider connections or changing actual source URLs. Preview settings and backdrops are local; OBS retains its own source dimensions and scene transforms. **Copy Stage URL** additionally exports the enabled layers as one transparent browser-source snapshot; see [Unified stage snapshot](docs/stage-source.md) for the current composition and synchronization boundaries.

Broadcast safe margins, independent artwork filtering and coordinated live cues are available across supported views. See [Studio and cross-view guides](docs/index.md#studio-and-cross-view).

## Project status

Early preview (v0.1.0). Browser sources are the normal streaming path. The optional native Linux chat source is experimental; provider capabilities and browser/OBS compatibility vary. The screenshots above were captured from the actual browser editor with synthetic fixtures, not live-stream footage.

## Advanced setup and behavior

### Alert configuration and playback

Events Presentation supports optional per-event text templates. For example, `raid title = Welcome, {viewer}!` and `raid message = {viewer} brought {count} viewers!`. Fields are viewer, channel, platform, count, bits, amount, currency and tier; absent fields retain the default wording. Viewer message quote displays only the actual supplied social-signal message, as bounded text by default. Optional inline artwork uses validated provider fragments and the selected Unicode service; see [inline event artwork](docs/event-inline-artwork.md). Load examples in the template editor to get started. Both settings preserve existing URLs by default.

Events also supports optional synthesized alert chimes: Bell, Pluck, Arcade, Soft, Marimba, Glass chord, Lo-fi, Fanfare and Sparkle, plus Auto by event type or Off. The five newer families support tier-dependent pitch. Volume is shared with optional local speech; type/tier/threshold overrides can select or mute individual sounds. Audition in the studio with an event type and optional tier; preview cards are silent to avoid duplicate audio. No audio assets or external requests are needed. Live sources play a cue only as the alert appears. A browser may block audio until user interaction; in OBS, use Interact on the browser source if needed and configure its audio routing. Blocked alerts are not replayed later. Existing URLs stay silent by default.

Events Triggers includes optional milestone priority, a bounded waiting queue (1–24), minimum cheer/raid/gift-subscription thresholds, waiting-alert merge window, repeat-follow suppression and an inter-alert quiet gap. A positive minimum requires source-supplied numeric evidence; zero leaves that filter disabled. Priority never interrupts the visible alert and protects queued milestones from ordinary bursts. Each type/tier override card has a Test this override action that replaces the studio Events preview queue with an explicit synthetic fixture, respecting rule precedence; ordinary browser sources do not receive these tests.

The Events preview playback panel supports Pause/Resume, Skip and Replay last with a waiting-alert count. Pause preserves the remaining dwell; arrivals remain bounded by the configured queue. Replay last uses the latest original presentation without consuming waiting alerts. Recent alerts retains up to 25 displayed originals and supports selective replay while idle. These controls affect only the Studio preview, not an independent OBS source. Enable Alert duration indicator under Events Presentation for a countdown line driven by the existing alert deadline (hidden under reduced motion).

### Named source profiles

GitHub Pages source profiles: open Live source profile in the inspector, name it, and choose Publish & sync. Named appearance settings persist in browser storage and update independent sources in the same origin and browser profile without reloading. The link includes the current appearance and selected channels as a fallback snapshot in other profiles. OBS usually uses its own browser profile, so an external editor does not live-sync into that separate profile: use a new snapshot link or open the editor in the same profile. Stop syncing retains the last committed settings; reopening the editor does not silently attach. Select a saved profile and choose Load & sync to resume from its saved appearance. Delete saved removes only the selected stored profile after confirmation; open sources keep their last appearance and new sources fall back to the URL snapshot. Stale sequential edits are rejected if the stored query differs from the last loaded version; this is not an atomic cross-tab lock. Browser profiles are scoped by view/name, limited to 64 records, and are not a cloud account or cross-device synchronization system. The original Copy link remains an immutable snapshot. No credentials are included in profile settings or links.

Local relay source profiles: open Live source profile in the inspector, name it, Publish & sync, and copy the stable source link into OBS. Committed edits sync without reloading the source; Stop syncing retains the last saved settings. Profiles persist on the local host, and reopening the editor requires an explicit new attachment. Ordinary copy links remain portable immutable snapshots. Profiles do not change provider/channel selection or require relay use for static overlays.

### Provider-authorized events

Twitch broadcaster events (local relay): in Accounts choose Enable broadcaster events to separately authorize read-only broadcaster event scopes. Only the authenticated broadcaster’s own channel receives eligible optional subscriptions; other channels and ordinary chat sign-in retain the existing chat-only behavior. The live source status lists confirmed active EventSub types and degraded/revoked status, not inferred subscription success. Hype Train, polls, predictions, goals and charity widgets support active-state recovery; stream state remains available as transport evidence.

### Hype Train and reward presentation

Enable **Hype Train widget** in Events Presentation and choose top or bottom placement. It updates an existing card per Twitch channel from Chatbus Hype Train snapshots, shows a determinate progress bar only when progress and goal are supplied, and removes completed trains after five seconds. Missing expiry is bounded by a five-minute local retention limit. The widget is off by default and retains at most four channels. **Test Hype Train** cycles a synthetic begin, progress, next level, and completion in the Events preview only.

Channel point rewards have a separate trigger toggle (enabled by default). Alerts use the reported reward title and optional viewer input when available. The optional viewer message quote displays the input literally; `{reward}` and `{cost}` are available in event templates when evidence exists. Twitch's real event delivery still requires broadcaster authorization.

### Polls, predictions and creator goals

Refresh broadcaster authorization in Accounts to grant read-only poll, prediction and goal scopes. Enable the individual widgets in Events Presentation; use Test polls, predictions & goals to exercise synthetic lifecycle snapshots in the preview only. Polls display reported vote totals; predictions display points and participant counts separately, including locked, resolved and canceled states. Goals display provider-supplied progress and explicit completion. Missing measurements are not inferred. The persistent widget lane stacks Hype Train and engagement widgets on the same edge. Goal and locked prediction cards remain until completion, replacement or source reset; the bounded widget cache retains at most twelve channel/family entries.

Chat and Wall trigger rules can select an exact reward ID: `reward-redemption:REWARD-ID -> confetti 5s`. Exact case-sensitive selectors win over the generic redemption rule. Use Load rewards to choose from the local relay’s authorized Twitch catalog or observed Kick reward IDs. In browser-direct mode the editor learns Kick reward IDs from live redemptions while the source is connected, without a relay. Observed entries are session-local, not a complete catalog; manual exact IDs still work.

### Shared Event appearance and motion

Events Appearance and per-type/tier overrides now offer Chat Paper, Phosphor, Cut Paper, Ink Wash and Holo Foil alongside the original event appearances. The actual Chat style rules and Wall material registry/resources are shared; Wall filters operate on the card's decorative backing, not its text. Existing event styles and defaults are unchanged. Compatible Chat/Wall one-shot keyframes are selectable in the alert entrance and exit lists. Persistent widget appearance, entrance, completion exit and durations are independently configurable in Events Presentation; progress snapshots do not replay arrival animations. Widget exits run inside the existing five-second completion hold. Continuous wall movement, collision, emote-fragment cinematics and per-letter chat animations are not applied to persistent data cards.

### Charity and Power-ups

Refresh broadcaster authorization to add read-only charity and Bits scopes. The optional Charity campaign widget displays the provider's exact currency and minor-unit precision; a progress bar is shown only if the raised and target currencies match. It supports start, progress, stop and explicit resume, using the shared persistent-widget appearance and motion. Charity donations, automatic Channel Points redemptions and Power-ups have their own event admission toggles. Automatic rewards use EventSub v2, paid built-in Power-ups use Bits Use, and custom Power-ups use their dedicated redemption subscription (broadcaster self-redemptions spend zero Bits). The overlapping Bits Use cheer/custom paths are intentionally ignored rather than issuing duplicate alerts. Free built-in Power-ups are not covered by this subscription selection. Test engagement & charity exercises campaign snapshots; Test charity / rewards / Power-ups cycles four preview-only notifications.

### Colorway palettes

Open the Colorway button in the Control Room toolbar for a searchable palette
picker and actual color swatches. The editor theme is saved locally in the browser. Each of the four overlay
inspectors defaults to Use control room theme; select any specific variant or
Overlay Kit original to override it. Presets retain inheritance rather than
baking in the current selection. Snapshot links resolve the inherited theme
when copied; attached named source profiles receive changes automatically
while syncing is enabled. Classic chat uses theme bubble and
message colors; Soft Events cards and widgets use theme surface, text and accent
roles. Wall uses palette accents for halo/trigger effects; avatars use theme
thought bubbles and nameplates. Viewer paint, emote artwork, creature colors,
the explicit preview backdrop and named material styles keep their own
appearance. Original preserves all existing defaults.

The bundled role snapshot comes from the committed Colorway corpus (166 variants
plus the base), resolving inheritance and variable aliases from active declarations
rather than historical palette comments. Theme selection is offline and does not
fetch QSS, fonts, icons, or palettes. Raw role values remain intact; separate web
foreground roles ensure readable text on opaque theme surfaces. Transparent chat
bubbles still depend on the actual OBS backdrop. Refresh the snapshot explicitly:
`node scripts/sync-colorway.mjs --repo=../colorway`; verify the recorded commit
with `node scripts/sync-colorway.mjs --repo=../colorway --check`.
Upstream source credits and license are retained in the data and
`licenses/colorway/`. The editor does not automatically detect OBS's native
theme or density; users can choose the same variant in both apps.

Twitch shoutouts (sent and received) and ad-break starts are optional alert
types, disabled by default. Refresh broadcaster authorization to grant the
read-only shoutout and ads scopes. The new types support the existing
appearance overrides, chimes, and Chat/Wall trigger rules (`shoutout -> pulse 5s`,
`ad-break -> pulse 5s`). Templates can use `{target}`, `{direction}` and
`{duration}` (reported ad seconds) when present. Shoutout audience counts
are not raid arrivals; ad notifications describe reported starts, not
individual viewers' actual ad exposure. Test individual overrides in the
Events preview.


### Twitch lifecycle and startup recovery

Refresh broadcaster authorization to include the read-only subscription scope. Dedicated EventSub subscriptions provide subscription starts, gifts, recipient and end lifecycle, resubscription messages and anonymous cheers; chat-native notices remain a fallback for unconfirmed subscriptions. Gift recipients and lifecycle end/update events do not create duplicate purchase alerts. Resubscription alerts support months, streak and message evidence when supplied. Dedicated subscription events do not distinguish Prime from other tier-1 purchases, and Twitch does not deliver an automatic renewal notification for every renewal.

The local relay retrieves authorized current polls, predictions, goals, charity campaigns, Hype Train status and custom reward definitions at startup. Joining browser sources receive current widget snapshots, not historical alerts; a fresh upstream session resets stale broadcast state, while a Twitch socket handoff preserves it. Multiple creator goals can coexist. In Chat or Wall → Triggers → Commands and channel events, choose Load Twitch rewards, select a reward and effect, then Add reward trigger. Exact reward IDs remain editable and the test button affects only the preview. Catalog changes are reflected on reload. This picker uses the local authenticated relay, not a remote reward-catalog service.

Free built-in Power-ups have no documented delivery in the selected EventSub transports. Private moderation/management scopes are not requested. The local fixture relay and Chromium tests verify the implemented behavior, but real broadcaster authorization, live delivery and native OBS CEF still require an authenticated runtime check.

### Chat and Wall presentation controls

Chat Content and Capacity include independent artwork filtering and readable message pacing. Wall Placement offers an optional camera/HUD exclusion region, with physics projection and clipping; Wall Artwork has independent provider/Unicode controls. Chat Typography provides font weights, letter spacing, legibility presets, timestamp locales and mixed-script wrapping. See [Chat guides](docs/index.md#chat) and [Emote Wall guides](docs/index.md#emote-wall).

### Optional local OBS scene automation

Map program scenes to existing named profiles and optionally pause the Events queue during a break scene. The local relay uses read-only OBS WebSocket v5 and keeps authentication server-side. See [local OBS scene-aware profiles](docs/obs-scenes.md).

### Local moderator pins

Events sources can optionally display staff-authored `!pin text` / `!unpin` announcements when no native pin is observed. Enable both pin controls in Events Presentation. See [local moderator pin commands](docs/local-pins.md).

### Local control dock

Optional local Playalong reactions can render heart, spark or bounce artwork in explicitly enabled Emote Wall sources. See [the local action protocol](docs/local-actions.md#playalong-reactions).

Opt into a named local source target and control alert playback, audio mute, overlay clearing and configured trigger tests from an OBS custom dock or local HTTP buttons. See [local action protocol](docs/local-actions.md).

### Extended trigger recipes

Chat and Wall trigger rules support explicit numeric event thresholds, custom cooldowns, VIP/subscriber permissions and synthesized chime pairing. For example, `cheer >= 500 -> confetti cd:20s sound:arcade 8s`. Use `style:paper`, `style:phosphor` or `palette:Synthwave84` for temporary appearance swaps that restore the latest saved settings, and `art:emotes` on confetti/rain to use the triggering message’s artwork. Use `chorus:5 -> confetti art:emotes 6s` to react to five distinct viewers sharing an emote. Priority arbitration protects active provider celebrations from viewer and staff commands. See [trigger syntax and audio ownership](docs/overlay-triggers.md).

### Capture, accessibility and coordinated effects

Each source supports action/title-safe margins and bottom clearance. Chat and Events offer crisp capture presentation and optional accessible companion announcements. Colorway status shapes distinguish states without relying exclusively on color. Matching nonzero choreography groups coordinate authorized live Wall cues with Chat, Avatars and Events in the same browser partition. See [cross-view guides](docs/index.md#studio-and-cross-view).

## Documentation

- [Complete documentation index](docs/index.md) — guides by workspace, hosting and integration.
- [Settings and URL reference](docs/options-reference.md) — defaults, ranges and accepted values for editor settings.
- [Technical reference](TECHNICAL.md) — runtime architecture and integration boundaries.
- [Experimental native OBS chat](docs/native-chat-source.md) — source properties, build/test guide, architecture and limitations.
- [Distribution and release readiness](docs/release-readiness.md) — licensing and source distribution.

## License

Overlay Kit's original project material is **source-available under the [Elastic License 2.0](LICENSE)** (ELv2), not an OSI-approved open-source license.

Streamers may use and self-host it on monetized streams. You may modify and redistribute covered software subject to ELv2, including keeping licensing and attribution notices and identifying modified copies. Providing others with substantial Overlay Kit functionality as a hosted or managed service is not permitted under ELv2, even if that service is free. Separate commercial licensing requires written permission from the relevant rights holder.

The source release does not bundle third-party npm implementation code; the normal installation fetches pinned packages directly. See [NOTICE](NOTICE) for project attribution and third-party boundaries, [third-party notices](THIRD_PARTY_NOTICES.txt) for dependency license texts, and [release readiness](docs/release-readiness.md) for source distribution guidance. Third-party dependencies, platform artwork and remote cosmetics retain their own terms; this license does not grant rights to those materials. The full license text governs in case of any discrepancy.
