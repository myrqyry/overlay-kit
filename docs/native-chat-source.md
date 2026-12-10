# Blitz Native Chat — experimental Linux OBS source

**Development status: December 5, 2026.** Overlay Kit remains browser-first.
The optional native source is a separately built, explicitly gated experiment,
not a supported production installation, a replacement for OBS Browser Source,
or a new upstream chat connector. The ordinary editor, browser-source URLs,
portable HTML exports and public build do not require Blitz or Rust.

## Choose the right source

| Path | Intended use | Requirements |
| --- | --- | --- |
| Browser Source (default) | All four Overlay Kit views, full existing appearance and artwork controls | Existing hosted or local browser workflow |
| Native Chatterino event feed | Authorized read-only Twitch/Kick messages for the existing browser renderer | Chatterino bridge and its existing discovery/grants |
| Blitz Native Chat (experimental) | Local normalized chat with an isolated native renderer | Linux OpenGL OBS, matching SDK/runtime, local Overlay Kit relay, Node and a qualified staged module |
| Direct Blitz GPU qualification source | Vulkan/OpenGL external-memory and semaphore research | Matching GPU UUID and driver extensions; isolated qualification host only |

The isolated chat source does **not** use the direct shared-texture renderer.
Its renderer process returns complete RGBA frames for upload by OBS. This
deliberate separation protects the host from tested renderer crashes and hangs.
It does not protect against all failures in a shared kernel or graphics driver.

## What the native source does

The registered experimental source is **Blitz Native Chat (experimental)**,
with OBS source ID 'blitz_isolated_chat_probe'. Its properties are:

| Property | Value |
| --- | --- |
| Local Overlay Kit relay port | 5219 by default; 1–65535 |
| Source scopes | Comma-separated canonical platform/channel keys; up to eight unique keys, e.g. 'twitch:room, kick:room' |
| Width | 640 by default; 1–1280 |
| Height | 360 by default; 1–720 |
| Responsive panel width | Off by default (440 px classic panel); on uses 94% of viewport with 3% left margin |
| Maximum messages | 4 by default; 1–8 retained rows (a short viewport may clip rows) |
| Font size | 18 px by default; 12–24 px |
| Row gap | 8 px by default; 0–24 px |
| Panel opacity | 50% by default; 0–100% |
| Fetch small static PNG/WebP artwork | Off by default; opt-in provider CDN requests |
| Emote artwork filter | Off (default), hide flagged compositions, known-static only; shared explicit metadata policy |
| Smooth ordinary chat churn | Off by default; retain or publish safe ordinary frames for up to 500 ms while newer work is pending |
| Refresh connection status | Reads local relay heartbeat/reconnect/disabled/helper failure and last successful renderer; not provider health |

Empty scopes disable the source. Scope strings use the existing platform
normalization (YouTube requires a case-sensitive video ID). The existing
control room must already have selected and connected the desired sources;
the native source merely filters their normalized messages. It never opens
provider connections, requests OAuth credentials, or sends provider commands.
Twitch and Kick synthetic upstreams were used in the actual loopback
qualification; YouTube and TikTok scope support follows the shared normalizer,
not a separate live-provider test.

The default presentation remains the classic four-row layout with text,
identity colors and the qualification artwork subset. The new numeric-only
controls change the bounded native layout without accepting arbitrary CSS or
HTML. Changing appearance settings starts a new local client epoch and
replays the server's bounded snapshot; it does not reconnect upstream
providers. Maximum messages bounds retained rows, not visible rows at all
heights. The row height remains 64 px. This is not the full Studio renderer:
motion, name paints, layered emotes, avatars, alerts and the wall are not
native features.

### Optional static artwork

Enable **Fetch small static PNG/WebP emotes and badges (provider CDNs)** only if
you want the native relay helper to make external artwork requests. The
default remains no remote artwork. Requests are restricted to exact HTTPS
Twitch emote/badge, BetterTTV emote, FrankerFaceZ emote and 7TV WebP emote CDN paths;
credentials, redirects, arbitrary URLs and query strings are rejected.
The known provider routes are mapped to their smallest documented-style
variant (Twitch 1.0/1, BetterTTV 1x, FFZ 1, 7TV 1x.webp), suitable for
the fixed 28/32 px art boxes, with a shared cache key. If that variant
is unavailable, the label remains. No generic host or format rewriting.
The helper accepts only small static raster files (at most 3,072 bytes,
128×128 pixels). Noninterlaced PNG allows 1/2/4/8-bit palette or grayscale
and 8-bit RGB/RGBA/grayscale-alpha, checks CRCs and bounded inflated
scanline size, strips selected inert metadata, rejects split nonconsecutive
IDAT, animation and unsupported chunks. WebP allows the bounded static
VP8L, VP8 and alpha VP8X/ALPH/VP8 subset, checks container framing and
dimensions, rejects animation and metadata chunks. The Rust worker applies
a separate decoder check to both formats before Blitz; WebP reuses the
already-locked image-webp 0.2.5 dependency with dimension/output bounds and
its decoder memory limit (upstream notes not all internal allocations
honor that limit). Unsupported, unavailable or relay-rejected files stay
escaped labels; a bitstream rejected only by the renderer can fail to draw
its image rather than restore the label. No AVIF/GIF or animated playback.

The memory-only cache holds up to 64 results, two concurrent requests and
32 attempts per 60-second window per relay helper. Each request has a
2.5-second abort deadline; success and failure entries expire after five
minutes and one minute respectively. No disk cache or credentials are
stored. The serializer limits inline artwork per row and falls back to
labels if a snapshot would exceed its 64 KiB transport limit. Late image
completions re-render only the currently retained rows, never an old message.
The document rebuilds after 64 distinct raster identities (PNG and WebP
together) or when raster art disappears, bounding Blitz's document image
cache. In the retained-renderer test, 512 successive distinct WebP changes
plus five mixed-format scene checks passed on each backend; measured
compute VRAM was 197 MiB at nine GPU process checkpoints. This is a
short synthetic workload, not a general memory bound.

Two public Twitch reduced-size PNG samples (1,242/2,424 bytes) and three
static 7TV WebP samples (1,202/2,200/1,594 bytes) passed relay validation.
The end-to-end local-relay tests use controlled PNG/WebP responses, including
packed palette PNG and exact WebP color checks, with no live provider
connection. Broad CDN and animated-art compatibility and full browser
presentation remain unqualified. External CDN requests reveal the
requesting connection's IP and requested artwork to the CDN.

## Architecture and lifecycle

    Existing Chatbus provider ownership
      -> existing local HTTP/WebSocket relay (/live, loopback only)
      -> supervised bundled Node relay client
      -> validated normalized events + bounded keyed HTML snapshots
      -> private socket and latest-revision admission in OBS
      -> isolated Blitz/Vello GPU worker (retained document/readback)
         or retained CPU worker after a recoverable renderer failure
      -> conventional RGBA texture upload and native OBS compositing

The relay client checks packet shape and size, canonical scopes, scoped
message IDs, heartbeat and reconnect epochs. It accepts no raw remote HTML
and uses the existing escaped serializer with bundled fixture artwork and optional validated static PNG/WebP rasters.
The private framing carries monotonically increasing revisions, bounded
payloads and explicit invalidation. The client never sends application
commands to the relay. This is a local trust boundary, not a sandbox or
authenticated remote service.

By default only an exact append of rows to the previous canonical snapshot
can preserve old pixels while a new frame is pending. Replacement, deletion,
capacity eviction, clear, scope or presentation change, size change or
disconnect invalidates the old frame. The strict path still only publishes
the latest requested revision.

Optional **Smooth ordinary chat churn** allows an ordinary new live message
to evict exactly the oldest row and append exactly one distinct row, with
the remaining canonical rows byte-identical and in order. The private relay
protocol explicitly identifies new live admissions and scoped moderation
fences. The host verifies the row transition rather than treating every
HTML change as safe. A delete, user/channel/global clear, badge or identity
patch sends a fence even if the row has already been evicted from the replay
buffer and the new HTML is identical. This is necessary because a previously
published frame can still contain that row. Unsafe changes advance a
presentation epoch and invalidate the old frame. A completed superseded
render may publish only if every intervening admission was safe, the epoch
and size are still current, and no more than 500 ms have elapsed since that
render started. The draw callback also blanks a pending old frame after
that age. A settled current frame does not expire just because chat is idle.
This is a bounded, opt-in presentation tradeoff, not a lossless timeline or
guaranteed latency from provider event receipt. Reconnect replays the
bounded server snapshot. A conservative try-lock can still skip a draw.

The short matched traffic test sends 1,500 synthetic messages per backend
at nominal 10 ms spacing and samples actual scene pixels for 15 seconds.
Strict GPU visibility was 111/163 (68.1%), versus 163/163 with smoothing;
strict CPU 152/165 (92.1%), versus 165/165 with smoothing. All modes recovered
the expected final four rows, clear and restore. These are discrete sampled
scene observations, not all OBS frames or a guaranteed FPS/latency result.

The renderer owns its own process, document, textures and staging buffers.
A bounded transport deadline and cancellation allow the host to retire a
crashed or hung worker before starting CPU fallback. No GPU external-memory
import or semaphore is used by the isolated source. An unreapable child
blocks replacement. Renderer and relay children are retired on source
removal. Actual GPU device loss, permanently stuck kernel calls and full
graphics-context destruction remain unqualified.

## Build and reproduce in scratch storage

These developer commands stage packages and use isolated OBS contexts or
disposable GUI profiles. They do not install into the normal OBS plugin
directory. No public native binary release exists.

Prerequisites: the repository's Node.js 24 / pnpm 11 toolchain and dependencies,
Rust 1.96+ (tested 1.100.1), C++17 compiler, CMake, pkg-config, matching Linux
libobs development files and runtime, Vulkan/OpenGL drivers and epoxy.
Python 3 with Pillow, NumPy, psutil and websocket-client, Xvfb and Chromium
are needed for the relevant pixel, GUI and browser checks. Hardware
qualification requires a working display and a supported matching Vulkan/GL
device. The exact pinned Blitz source and Cargo lockfile are tracked by the
qualification scripts. Initial dependency fetching requires network access.

From the development checkout, install dependencies, then use a dedicated
scratch filesystem with sufficient space (builds retain artifacts).

~~~sh
pnpm install --frozen-lockfile
BLITZ_PROBE_GPU=1 BLITZ_PROBE_OBS=1 BLITZ_PROBE_INTEROP=1 \
  tests/benchmarks/blitz/run.sh
~~~

The script prints its marked scratch directory. Set BLITZ_PROBE_SCRATCH
beforehand if /dev/shm is unsuitable. For the complete optimized suite,
reuse that directory as the source/Cargo cache and create a separate marked
release directory. The release build is offline and needs the dependencies
already cached by the preceding debug build.

~~~sh
export BLITZ_PROBE_WORKDIR=/path/to/marked-debug-qualification
export BLITZ_PROBE_RELEASE_WORKDIR="$(mktemp -d /path/to/build-cache/blitz-release.XXXXXX)"
touch "$BLITZ_PROBE_RELEASE_WORKDIR/.blitz-probe-owned"
BLITZ_PROBE_SOFTWARE_NEGATIVE=1 BLITZ_PROBE_GUI_LIVE=1 \
  BLITZ_PROBE_JOBS=4 tests/benchmarks/blitz/run-gpu-release.sh
~~~

Replace the two example paths with real writable directories. Do not run
debug and release runners concurrently against the same source cache.
Set BLITZ_PROBE_SOAK=1 for the additional minute-long paced test on each selected backend; it collects process PSS and NVIDIA compute-process memory when available. Set BLITZ_PROBE_ROLLING_COMPARE=1 to include the separate paced strict/rolling comparison for the selected backends. The software-negative flag exercises the tested Mesa llvmpipe fallback
and negative UUID/capability gates; other drivers may have different
capabilities. The GUI flag adds a disposable software-rendered OBS session.
Existing system-wide modules may still load and initiate incidental update
requests. No recording/streaming or real provider connection is necessary.

To repeat just the complete isolated module suite after the optimized build:

~~~sh
export XDG_RUNTIME_DIR="$BLITZ_PROBE_WORKDIR/xdg"
export PYTHONDONTWRITEBYTECODE=1
BLITZ_PROBE_SOFTWARE_NEGATIVE=1 BLITZ_PROBE_GUI_LIVE=1 \
  tests/benchmarks/blitz/run-isolated-module.sh \
  "$BLITZ_PROBE_RELEASE_WORKDIR/obs-build" \
  "$BLITZ_PROBE_RELEASE_WORKDIR/retained-comparison/snapshots" \
  "$BLITZ_PROBE_RELEASE_WORKDIR"
~~~

The staged plugin contains the shared OBS module, isolated renderer executable,
private Rust library and bundled relay-worker.cjs. The bundled helper depends
on the absolute Node executable found at CMake configure time. A staged
package is not a portable redistributable. All module registration is gated
by BLITZ_OBS_QUALIFICATION=1; the runners set it only in their test hosts.
Do not enable it globally in a normal OBS session. Ordinary Browser Source
continues to be the recommended usage. Keep the generated logs and remove
only the specifically owned scratch directories when finished.

## Compatibility and limitations

This experimental Linux OpenGL source has been exercised with controlled local relay input. It is not full Studio feature parity. Real-provider sustained load, broader artwork formats, hardware and driver combinations, and redistributable native packages are not qualified. Use the normal Browser Source for streaming.
