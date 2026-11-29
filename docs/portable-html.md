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

Portable builds expose Twitch and Kick only and always use the existing
direct browser transport. Each file has its own connection and does not
join the hosted shared-worker pool or the same-origin editor fixture
bridge. It does not discover a localhost API, launch anything, or depend
on the editor or its hosting origin for rendering. Internet is still
required for live data, external provider images/emotes/cosmetics, optional
Google Fonts and Kick's public transport descriptor. Native authenticated
events and public YouTube/TikTok are not qualified; selections of either
provider are explicitly rejected at export. User-local role artwork is
intentionally excluded for portability and to preserve license boundaries.
No new permission, browser bypass, relay or native OBS dependency.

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
