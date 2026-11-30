# Portable HTML browser source

Product requirement: no separate application or companion installation,
terminal, or manually managed service. A downloaded local HTML source is
an equally valid alternative to a hosted browser-source URL. OBS remains
an ordinary browser-source consumer.

Both production build commands generate one shared portable template
alongside the normal editor. `scripts/build-portable.mjs` builds the existing
source entry and renderer into a classic script and inlined CSS using Vite.
The build rejects extra emitted chunks/assets and external JS imports.
The portable build excludes the shared worker and user-supplied local
Kick artwork explicitly and removes the editor-only font stylesheet.
It retains the existing GSAP headers and embeds license/attribution
notices. The generated template is not committed source.

The editor's HTML file action normalizes settings for the selected view,
takes the current public source selection, embeds the URL-encoded query as
an escaped data attribute and downloads one HTML file. The normal URL
and local-source rendering logic are shared; no alternate renderer or
provider normalizer. No raw URL query, account keys, private profile
identifiers or preview parameters are copied. No sources means live=0.
The file is a snapshot, not a profile subscription.

Portable builds expose Twitch and Kick only and default to the existing
direct browser transport. Each file has its own connection and does not
join the hosted shared-worker pool or the same-origin editor fixture
bridge. It does not discover a localhost API from the local file, launch anything, or
depend on the editor or its hosting origin for rendering. Internet is still
required for live data, external provider images/emotes/cosmetics, optional
Google Fonts and Kick's public transport descriptor. Public YouTube/TikTok selections are explicitly rejected at export. User-local role artwork is
intentionally excluded for portability and to preserve license boundaries.
No browser-security bypass, mandatory relay or native OBS dependency.

## Optional Chatterino pairing

Enable the local stream and automatic discovery in Chatterino's OBS-focused
settings for your selected channels. Optionally consent to listing shared rooms.
The Pages editor exposes Chatterino options only after successful detection.
Add a channel without starting live preview, then check **Pair downloaded HTML**
before downloading. The editor requests a distinct portable, read-only,
channel-scoped grant for each shared Twitch/Kick source. The HTML stores only
those explicit grants, not the master bridge token or platform credentials.
The normal HTML export remains unpaired by default. In Automatic mode
unpaired sources use direct Chatbus; Chatterino-only requires every selected
source to pair successfully. A paired file is private; do not upload or share
it. Rotate the bridge token to revoke grants and re-export to restore access.

The portable runtime accepts these grants only from its embedded configuration.
It does not probe the bridge from an opaque origin. Both Chromium file:// and
OBS CEF's http://absolute origin can use the distinct portable grant. No
discovery grant can authorize a different room. A paired file still requires
the local Chatterino instance to receive native events; in Automatic mode
it can fall back to public Chatbus when unavailable.

## Verification (2026-11-30)

- Channel catalog and offline configuration follow-up: 864/864 tests, typecheck,
  Pages and normal builds passed. Isolated browser smoke started without a bridge,
  verified hidden controls, launched the native fixture, detected its catalog,
  added a room without SSE or provider sockets, enabled native preview with the
  visible Chatterino chip, disabled preview, then downloaded and rendered the
  paired file independently. No live user account or OBS session was changed.

- 862 Overlay Kit tests across 164 files, typecheck, production Pages and
  normal builds passed.
- `C7_NATIVE_FIXTURE=PATH node tests/manual/portable-download-smoke.mjs`
  verified real Studio selection, font customization, explicit pairing,
  download, independent local-file rendering, and no master-token export.
- `scripts/test-chatterino-discovery-browser.py` serves unpublished Pages
  assets at their trusted HTTPS origin through Chromium DevTools interception,
  grants normal local-network permissions, and verifies native discovery
  plus a paired file with no provider sockets.
- `tests/manual/shared-browser-obs-smoke.py --mode native-discovery --native-fixture PATH`
  (run in a loopback-only network namespace to reserve ports 5219/5220)
  verifies actual isolated OBS 32.2.0 / CEF 127 software rendering: one
  ordinary browser URL and one paired Local File simultaneously receive
  common native message IDs with no shared worker or direct socket.
  This proves loopback-hosted assets in OBS and HTTPS-origin Chromium
  behavior, not a deployed GitHub Pages release or authenticated upstream traffic.

## Verification (2026-11-28)

- Four focused regression tests: normalized settings/source identity,
  no credentials or preview/profile parameters, unsupported provider
  rejection, HTML attribute escaping and no default source on empty selection.
  Full suite 776/776 across 149 files; typecheck and both production builds
  passed, including 70 dependency notices.
- Template 823386 bytes, single classic script and stylesheet, no external
  CSS imports or additional application files. Remote optional assets
  continue to use existing provider paths.
- `node tests/manual/portable-file-smoke.mjs` and
  `OVERLAY_SMOKE_PLATFORM=kick OVERLAY_SMOKE_CHANNEL=gaules node tests/manual/portable-file-smoke.mjs`:
  real Twitch and Kick chat rendered from file:// in Chromium, no page errors,
  no extra local file or local server requests. Kick logged CORS failure on a
  metadata fallback and a 404; real chat still arrived. Provider enrichment
  is not guaranteed under local origin restrictions.
- `node tests/manual/portable-download-smoke.mjs`: real production Pages editor,
  live channel selection and font size edit, download, editor closed and
  fresh browser context opening downloaded file; actual live Twitch chat
  rendered without requesting the editor origin or other local files.
- `python3 tests/manual/shared-browser-obs-smoke.py --mode portable` and
  `python3 tests/manual/shared-browser-obs-smoke.py --mode portable --platform kick --channel gaules`:
  isolated native OBS 32.2.0 / CEF 127 software rendering, two actual
  Local File browser sources with same real message ID, two direct sockets,
  no page errors. The instrumentation reports only message IDs to a
  temporary loopback test probe; the real artifact does not use this.
  OBS uses its http://absolute local-file origin, not a normal file://
  origin. No user scene collection or plugin modified.
- Normal Pages live shared-worker smoke passed after factory extraction,
  including blocked-worker fallback and surviving independent source.
- Remaining qualification: live Wall/Avatars/Events export behavior,
  hardware-accelerated CEF and Windows/macOS; real YouTube restricted-key
  compatibility; optional offline asset caching. No push or deployment.
