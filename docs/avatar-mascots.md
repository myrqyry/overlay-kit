# Trusted local avatar mascots

Custom hosts can replace the creature body with a locally authored canvas or sprite-sheet renderer without changing the avatar world. This is the same explicit local registration pattern as the chat and wall style packs, not a marketplace or remote script loader.

Import the registration API and scene from the public package entry point:

```ts
import { registerAvatarMascot, createAvatarScene } from '@myrqyry/overlay-kit';

const unregister = registerAvatarMascot({
  id: 'local-star',
  name: 'Local Star',
  description: 'A small pixel mascot',
  create() {
    return {
      draw(ctx, frame) {
        ctx.fillStyle = frame.color;
        ctx.fillRect(-12, -28, 24, 24);
        ctx.fillStyle = '#26313c';
        ctx.fillRect(-7, -20, 4, frame.pose.closedEyes ? 1 : 5);
        ctx.fillRect(3, -20, 4, frame.pose.closedEyes ? 1 : 5);
      },
    };
  },
});

const scene = createAvatarScene(root, { mascot: 'local-star' });
// Supply normalized Chatbus messages with scene.receive(message).
scene.configure({ mascot: 'builtin' });
scene.dispose();
unregister();
```

`listAvatarMascots()` and `getAvatarMascot(id)` expose the registered descriptions. IDs are lowercase stable identifiers (up to 40 characters); duplicate IDs and the reserved built-in ID are rejected. Registration returns an idempotent unregister callback. An already mounted adapter keeps its own lifetime until the host switches away or disposes the scene; unregister removes it from subsequent selection. Unknown IDs use the built-in procedural species. To retry a failed adapter or select a newly registered ID after a failed lookup, switch away and back.

The scene creates one adapter instance and one private 56 × 44 pixel raster for the selected custom mascot, reused across all viewers. The adapter draws synchronously in the original grid (x −28 to 28, y −44 to 0), with the ground at y=0. The frame provides the species, selected body color, pose, activity and animation timestamp; no message text or mutable actor is passed. The host may use a predecoded, trusted local sprite sheet via standard Canvas `drawImage(sheet, sx, sy, sw, sh, dx, dy, dw, dh)`. Keep the source image local and manage its resources in the adapter's optional `dispose`. Transparent pixels and nearest-neighbor body compositing preserve the pixel-art appearance. Existing species selection, role props, shadows, depth, names, speech, emote thoughts and motion remain scene-owned.

The scratch context is reset for each draw (canvas-width reset fallback for browsers without CanvasRenderingContext2D.reset). Its bounded raster clips body artwork and isolates drawing transforms, clips and other canvas state. Do not change raster dimensions, access the hosting document from draw, start timers, create additional animation loops, or perform network activity in an adapter. This is a contract for trusted code, not a security sandbox; arbitrary JavaScript can still access its environment. If creation or drawing throws, the custom adapter is retired, its resources are released once and the built-in sprite takes over. Host code should release any partial allocations if its factory throws before returning an adapter.

The shipped Sprout, CRT Buddy and Lantern Spirit mascots are selectable in Studio under Avatars → Behavior → Mascot body and use the avatarMascot URL/settings field. Original procedural species remain the default. Custom registered adapters are still programmatic host options, deliberately not chat commands, arbitrary URL IDs, portable presets or a stock Studio upload feature. A custom host must explicitly import/register its local adapter and select its ID; no code is fetched or evaluated by the registry. Unregister and dispose are separate operations. No additional scene transport, RAF, or timer is introduced.

## Qualification

Three initial regression tests failed due to the missing module, then passed, covering stable IDs, registration, per-scene raster reuse, lifecycle and built-in fallback. Twenty-nine focused tests and all 1,009 tests in 194 files passed, along with TypeScript and local/hosted/Pages/portable builds. Real Chromium custom host imported the public package entry, rendered a two-frame locally generated sprite sheet, verified actual tint and crown pixels, isolated unbalanced canvas transform/save state, retained the actor on species/mascot changes, left the independent scene unaffected, retired a throwing adapter once without compositing its failed raster and released all scene canvases. The shipped-mascot integration was verified in the stock Studio with real Chromium: each of the three built-in choices round-tripped through the source URL and produced its distinct body-color pixels on the live preview canvas. An isolated Linux OBS 32.2.0 / CEF Chromium 127 hosted-stage test also verified distinct pixels for each shipped mascot, hot switching on the same canvas, and restoration of the original creature. Custom registered adapters remain host-only; their native CEF behavior and mascot GPU performance are not qualified.

Repeat native shipped-mascot qualification after a production build with `pnpm exec tsx tests/manual/stage-obs-smoke.mts --mascots`. The fixture uses a temporary OBS profile and software GL; it does not connect to a real provider or broadcast.
