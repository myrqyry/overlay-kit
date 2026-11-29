# Browser-native shader FX investigation

## Boundary and direction

Overlay Kit's DOM chat and wall preserve provider artwork, animated images,
zero-width emote layers, badges, paint, accessible text, timers and moderation.
Do not replace those renderers just to add effects. The existing wall
constellation draws a separate Canvas2D layer with cached geometry; wall
materials already use local SVG SourceGraphic/SourceAlpha filter graphs.

A single transparent WebGL2 canvas per enabled view can render procedural
effects (event rings, sparkles, trails, energy fields, confetti) from bounded
event/anchor uniforms without sampling provider imagery. Start with Wall,
then adapt to Chat/Event arrivals; activate only during an effect's lifetime.
The ordinary disabled path must not create a WebGL context or run a ticker.
Use cached placement/resize evidence, not per-frame DOM geometry scans.
Preserve the DOM scene and use an independent, pointer-inert layer with a
defined stacking contract. Context creation failure or loss must preserve
normal overlay rendering; qualify a CSS/SVG fallback before shipping.

Actual image distortions can use the existing CSS/SVG filter path where it
expresses the intended effect. A GPU emote-texture path would require explicit
CORS-approved loads, bounded texture memory, transparent alpha handling and a
fallback to the original DOM artwork on failure; animated provider images,
GIFs and layered artwork need separate qualification. WebGL does not expose a
texture of arbitrary rendered HTML, or the OBS video/background behind the
browser source. Screen capture, DOM screenshot libraries, mandatory local
companions and remote shader execution are not proposed.

HyperShaderFX's native OBS shader dialect uses OBS effect techniques,
texture/sampler state, uniforms and host-specific multipass buffers. Its
native standard header and ripple glass shader are useful conceptual references,
not drop-in WebGL code. The inspected hypershader tree is GPLv2-licensed while
Overlay Kit is EL2.0; do not copy code across that boundary without a provenance
and licensing review. This probe uses original GLSL ES 3.00 analytic rings.
Future portable contracts can express resolution/time, bounded event uniforms
and explicitly owned ping-pong buffers without depending on OBS semantics.
Do not assume direct access to OBS audio or the full scene.

References:
- https://registry.khronos.org/webgl/specs/1.0/ (cross-origin textures)
- https://developer.mozilla.org/en-US/docs/Web/SVG/Guides/Filters
- https://github.com/obsproject/obs-browser (CEF browser-source boundary)

## Actual local qualification (2026-11-28)

Reproduce, from the development checkout, using local Chromium and Playwright:

```sh
FX_GPU=1 node tests/benchmarks/shaders/transparent-fx-probe.mjs
node tests/benchmarks/shaders/transparent-fx-probe.mjs
```

PLAYWRIGHT_ENTRY and BROWSER_BIN can override paths. The first run requests
ANGLE OpenGL hardware; the default explicitly uses SwiftShader. Both verified
the reported backend. No new dependency, global install, live provider call or
production source changes. The probe runs in a real Wall document with 40
actual synthetic DOM emote items. One bounded 8-pulse fragment program draws
a fullscreen triangle behind the DOM, with explicit straight alpha and no
depth/stencil/MSAA. Pixel checks verify transparent idle/outside/center,
a visible ring, movement away from the original sampled position and expiry.
Existing items remain connected, program/shaders are deleted, the context is
released via WEBGL_lose_context when available and the canvas is removed.
The probe does not yet exercise a production scheduler or context-restoration
lifecycle.

| Drawing buffer | RTX 2070 SUPER p50/p95 ms | SwiftShader p50/p95 ms |
|---|---:|---:|
| 640 × 360 | 0.1 / 0.6 | 4.0 / 5.6 |
| 1280 × 720 | 0.2 / 1.3 | 14.2 / 18.4 |
| 1920 × 1080 | 0.2 / 0.9 | 29.0 / 32.5 |

These are twenty samples after four warmups per size, one synchronized draw
plus 1-pixel readback, from two simultaneously launched isolated Chromium
processes. Includes driver/queue/readback cost and clock quantization; not GPU
timer-query results, application FPS, full-frame compositing cost or a fair
cross-backend throughput benchmark. Backend strings were ANGLE NVIDIA
GeForce RTX 2070 SUPER/OpenGL 4.5 and ANGLE SwiftShader Vulkan 1.3. Both
passed actual shader compilation, pixel assertions, DOM preservation and
zero WebGL errors. No native OBS CEF, other OS/GPU, actual CORS image upload,
context restoration, multipass feedback or sustained mixed-source stress
qualification yet. Running in software is materially costly for this workload;
do not infer that WebGL is always accelerated.

## Proposed next gated experiment

1. Create a small opt-in FX layer with a finite active pulse queue, one RAF,
   resize pool subscription, bounded backing-buffer pixels and pause/stop on
   idle/hidden/dispose. No new framework and no external shader assets.
2. Qualify effect opacity and source alpha on different OBS backgrounds;
   keep the renderer usable without WebGL and verify loss/restore.
3. Test the actual built Pages and portable paths in isolated native OBS CEF,
   hardware and software where available, with existing emote wall stress.
   Compare low/full resolution and effect off/on with no synchronous readback
   in the production hot path. Only ship a measured safe configuration.
4. Add independent original shader effects and bounded multipass history
   after the first one-pass lifecycle is proven. Do not publish unfinished
   shader features by default.

## Recursive emote snakes (requested 2026-11-28)

The desired effect is spinning, flying emotes followed by recursive copies
of their own image history, not procedural lines or unrelated particles.
An original test-only WebGL2 ping-pong implementation uses two RGBA8
framebuffers. Each step transforms and decays the previous output, then
composites a new rotated emote texture over that history in premultiplied
alpha. The read and write textures are always distinct. Explicit floor
quantization ensures low-alpha history can actually reach zero instead of
becoming stuck at the last nonzero RGBA8 value.

```sh
FX_GPU=1 node tests/benchmarks/shaders/recursive-emote-probe.mjs
node tests/benchmarks/shaders/recursive-emote-probe.mjs
```

Both actual RTX 2070 SUPER ANGLE GL and SwiftShader Vulkan passed: transparent
initial buffer, fresh artwork alpha255, previous location alpha242 after
injecting the next head, new location alpha255, outside alpha0. A 90-degree
history-only transform moved the old artwork into the predicted region
(alpha242) and cleared its former region. After 180 empty steps the whole
RGBA buffer was zero. A winding 100-step trajectory using the bundled
smile, heart and hat SVG textures yielded 49012/49117 nontrivial-alpha
pixels. Zero GL errors and explicit resource cleanup. At 640x360 the two
history textures occupy about 1.76 MiB combined; measured draw plus
synchronized 1px readback p50/p95 were .2/.9ms hardware and 1.5/2.5ms software
(90 samples per backend, simultaneous runs, not full frame or FPS metrics).

This is a controlled trajectory of one textured head, not the live wall
renderer or a native OBS capture. It does not yet validate provider CORS,
animated image frames, multiple heads, existing FFZ layers, or the shader
lifecycle. The next design should keep these separate knobs: continuous
swirling flight and spin, trail half-life, feedback zoom/twist, stamp
spacing/density, trail strength and capped render resolution. Multiple heads
should share one history pair, injecting their current artwork with bounded
batching rather than allocating a canvas or history per emote. Trail half-life
should be time-based. Preserve DOM artwork when GPU texture access fails.
Moderation/clear must clear affected trails (initial safe option: clear all
history for moderation, since the shared texture has no per-sender identity).
A direct native OBS texture filter on the existing Wall source is another
possible route; the inspected Afterimage Press and Sight Flow Echo shaders
preserve current source alpha, so they do not by themselves implement these
transparent-area trails. No copying GPLv2 shader source into Overlay Kit.

## Production first step

The first released version is [Recursive trails](wall-recursion.md), using
the already-loaded DOM images and a shared Canvas2D history pair. It gives
the requested snake-like image feedback even on non-CORS artwork; the
separate WebGL2 probes remain reproducible experimental evidence, not
claims of a shipped GPU shader pipeline. No additional texture fetch or
GPU-readback path was introduced. The next GPU-specific expansion should
only occur where it improves real rendering while retaining this safe
fallback.
