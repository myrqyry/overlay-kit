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

Direct portable delivery supports Twitch and Kick and defaults to the existing
direct browser transport. Each file has its own connection and does not
join the hosted shared-worker pool or the same-origin editor fixture
bridge. It does not discover a localhost API from the local file, launch anything, or
depend on the editor or its hosting origin for rendering. Internet is still
required for live data, external provider images/emotes/cosmetics, optional
Google Fonts and Kick's public transport descriptor. YouTube and TikTok selections require matching explicit native pairing grants; direct portable delivery is unsupported. User-local role artwork is
intentionally excluded for portability and to preserve license boundaries.
No browser-security bypass, mandatory relay or native OBS dependency.

## Optional Chatterino pairing

Enable the local stream and automatic discovery in Chatterino's OBS-focused
settings for your selected channels. Optionally consent to listing shared rooms.
The Pages editor exposes Chatterino options only after successful detection.
Add a channel without starting live preview, then check **Pair downloaded HTML**
before downloading. The editor requests a distinct portable, read-only,
channel-scoped grant for each selected supported shared room. The HTML stores only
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
it can fall back to public Chatbus for Twitch/Kick when unavailable; YouTube/TikTok require their matching native grant.

## Portable composed stage

**Download Stage HTML** in Composite exports the current composition as
one local file. The new stage template includes the single-overlay
template and a shared stage transport/cue owner, using the same
normalized source selection and optional explicit grants as solo exports.
Each enabled layer retains its own embedded renderer and normalized
rectangle; the parent connects once per selected room. Ordinary solo
exports still have their own independent transport. See
[Stage source — Portable stage HTML](stage-source.md#portable-stage-html)
for the runtime boundaries and fast export options.
