# Overlay Kit motion controls

Motion is scoped to each browser-source view. Each control is available in its own editor inspector and its corresponding URL/preset. Enter/exit durations are independent where exposed; these are visual transformations, not movement of the document layout every frame.

| Surface | Entrance | Exit | Lifecycle |
| --- | --- | --- | --- |
| Chat bubble | Existing entrances plus Blur Focus, Curtain Wipe, Glitch Split, Dissolve, Split Flap, Fold Collapse | Existing exits plus Blur Out, Curtain Close, Glitch Split, Dissolve, Split Flap, Fold Collapse | Natural expiry retains row until exit completion; moderation deletion is separate/immediate |
| Chat letters | None, Fade, Rise, Pop, Scramble, Slide, Drop, Flip, Twist, Wave, Spring, Drift, Soft Land, Typewriter, Split Flap, Stagger Fade, Blur Focus, Curtain Wipe, Glitch Split, Dissolve, Fold Collapse, Gravity Drop | None, Fade, Sink, Scatter, Slide, Flip, Shrink, Twist | One-shot entrances are capped at 120 graphemes; emotes, media and badges remain intact. Natural expiry waits for final exiting glyph; moderation removes immediately |
| Emote Wall | Existing entrances plus Blur Focus, Curtain Wipe, Glitch Split, Dissolve, Split Flap, Fold Collapse | Existing exits plus Blur Out, Curtain Close, Glitch Split, Dissolve, Split Flap, Fold Collapse, cinematic and color effects | Inner visual handles one-shot entrance/exit; outer entity handles looping path. Natural expiry and capacity eviction use exit; moderation/clear/dispose remove immediately |
| Events | None, Rise, Pop, Sweep, Unfold, Flip, Spring, Blur Focus, Curtain Wipe, Glitch Split, Dissolve, Split Flap, Fold Collapse | None, Fade, Sink, Shrink, Flip, Spring, Blur Out, Curtain Close, Glitch Split, Dissolve, Split Flap, Fold Collapse | Entrance → display hold → exit → next queued alert, or transparent empty state |

## Tune and compare Wall motion

In Studio, open **Emote Wall → Movement → Tune and compare motion** with the Wall preview enabled. The tuner uses [DialKit](https://github.com/joshpuckett/dialkit) sliders and the existing motion option definitions, including their bounds, units and conditional controls. Select paths, trajectories, impact and easing directly, or adjust speed, distance, timing, optics, environmental forces and recursive trails where applicable. New controls appear when their owning mode is selected. Use **Test emote** in the tuner to send a synthetic sample to the Wall only for entrance and exit effects; continuous motion and applicable physical settings update the existing Wall objects.

Variations A and B begin from the committed Wall settings. Switch between them in the variation menu, Duplicate the current variation (up to eight total), or Reset it to the committed starting point. All variations are temporary and in memory. No additional frame, screenshot of the editor, source writer, live connection or preference store is required.

**Apply tuning** commits the selected variation to the ordinary Wall settings as one history entry. Undo and Redo work normally; save a regular Wall preset to keep a named result. **Discard tuning**, selecting another overlay, or changing other settings restores the committed preview and releases the tuner. Drafts never change the copied source URL or attached live profile. The normal source URL, preset format and portable HTML exports remain authoritative; the tuner code loads only in Studio on demand.

## Golden-ratio motion polish for primary Chat and Emote Wall (November 2026)

The golden-ratio treatment initially applied only to **command/event trigger effects**. It now extends to the actual Chat/Emote Wall content motions, preserving all existing option names, saved durations, user-selected effects, live/preview message behavior and ChatBus transport.

- **Wall continuous paths:** Float (default), Bounce, Sway and Flutter retain their specified travel distances and cycle periods while using softer timing and φ-derived path anchors (38.2% and 61.8%). Smaller rotational excursions and less dramatic flutter scale make mixed emotes feel less jittery. Orbit remains **linear** to preserve its intended even circular motion; collision stays governed by its own physics loop, not CSS.
- **Wall entrances/exits:** Popular Pop, Spring, Drop, Fade and Drift now settle or release over the same proportional keyframes; the remaining one-shot Wall animations inherit shared soft entry and departure easing without replacing the more deliberate stepped Glitch effects. The outer moving item and inner image material/filter axes remain independent.
- **Chat bubbles and letters:** Default Rise, the Slide and Pop entrances, Soft Land, Fade and Float Away exits and representative per-letter motions use quieter overshoot/hold proportions. Other ordinary one-shot Chat and letter effects use shared tuned easing. Existing Typewriter/character Scramble timing and DOM visibility remain under their original timer owners; no emotes or media are broken into glyphs.
- **Existing-row reflow:** When manually enabled, FLIP uses a gentle decelerating cubic-bezier curve with the same chosen duration, independent CSS translate and its existing fallback for older CEF environments. The default remains disabled.
- **Reduced motion:** Now also suppresses the **outer perpetual Wall CSS paths**, not just inner emote entrances/exits. Collision physics already has its own reduced-motion contract. Chat row/letter animations and Typewriter continue to respect their separate no-motion paths.

The ratio φ ≈ 1.618 is a composition constraint for timing and path anchors, not a scientifically validated ideal. No new shader, provider API, animation timer or library is needed. Default **motion choices** remain Float for Wall and Rise for Chat, while Wall emote entrance/exit, Chat letter animation and smooth reflow still honor their established disabled defaults.

Verified with focused motion/reflow tests and Chromium at 960×540 for active Wall Float + Pop, active Chat Rise + Soft Land, opt-out and reduced-motion modes. Native OBS CEF remains unverified.

## Context-aware Chat animation durations

In **Chat → Animations**, the timing controls appear immediately beside the
effect that owns them. Their stored values survive temporary hide/show:

- **Message entrance → Entrance duration** appears unless the message entrance
  is None. This adjusts `enterMs` (120–1200ms), controlling the entire bubble
  with its badges and background.
- **Letter entrance → Letter entrance duration** appears unless the letter
  entrance is None. This adjusts `letterEnterMs` (120–1200ms), controlling
  each grapheme's CSS effect or Scramble/Split Flap reveal. Typewriter instead
  maps the duration setting to a 30–110ms per-glyph typing cadence; other
  effects retain the existing 14ms per-letter stagger.
- **Smooth message movement → Movement duration** appears only while smooth
  movement is on. This adjusts `reflowMs` (100–1000ms) for existing chat
  rows being repositioned, not new message/letter entrances.

Message and letter entrances can run simultaneously with **independent
durations**. The defaults are 320ms each. Version-1 presets and older OBS URLs
which previously only had `enterMs` preserve their established letter speed:
when `letterEnterMs` is missing, it inherits the old `enterMs` at import.
The new field is optional in a URL, but is explicitly emitted when necessary
to distinguish a default 320ms letter duration from a customized message
entrance duration. Disabling any effect hides its timing control without
deleting the value from saved settings.

## Text animation specimen adaptations

Nine one-shot chat entrances were adapted from the [Text Animations specimen gallery](https://codepen.io/web-strategist/pen/dPNmvGo): Typewriter, Split Flap, Stagger Fade, Blur Focus, Curtain Wipe, Glitch Split, Dissolve, Fold Collapse, and Gravity Drop. Similar existing effects (including Scramble, Flip and Wave) were not duplicated. These are local CSS and bounded per-grapheme presentation effects, not external script dependencies. **Typewriter layout and continuity:** unrevealed graphemes *and spaces* are removed from layout until their turn, rather than hidden with opacity while reserving line width. This prevents empty gaps and premature wrapping of later words or compact links. One bounded row timer reveals each grapheme at the selected 30–110ms cadence and moves the zero-width blinking caret with it. When a new chat arrives, older Typewriter rows keep progressing independently, including during smooth reflow. Visual-only appearance refreshes preserve the existing content, letter nodes, and running animation; structural changes (such as changing link representation or letter-motion mode) still rebuild presentation without replaying entrance animations. Timer ticks catch up after browser throttling; expiry, moderation, and disposal clean up the timer/caret. The exported standalone renderer leaves all text visible until a ChatFeed actually owns the animation. Reduced motion reveals everything without the cursor. Split Flap shares Scramble's capped timer/reveal lifecycle, including cleanup on expiry, moderation, and disposal. Hover-, cursor-, scroll-, indefinitely looping, text-changing, and canvas-driven demos are not imported into unattended chat; those would require separately owned controls and lifecycles.

## Emote Wall: image-adapted text entrances

Six one-shot entrances adapt the earlier Chat text animation vocabulary to full layered emote artwork: **Blur Focus**, **Curtain Wipe**, **Glitch Split**, **Dissolve**, **Split Flap**, and **Fold Collapse**. They are selectable in **Wall → Movement → Emote entrance**, saved in presets and encoded by the existing `wallEnter` URL key, for example `wall.html?wallEnter=glitch-split&motion=orbit`.

These effects animate the outer `.overlay-wall-visual` while preserving the existing intrinsic-alpha emote (including overlays) and its composable Material / Color Treatment / Edge Finish filters on child artwork. They do not create additional fragments, canvas surfaces, loops, or timers. Transient blur, clipping and chromatic ghosting clear after the entrance; reduced-motion disables animations. Entrance effects apply to newly admitted emotes, while already-visible emotes and continuing motion remain in place when the editor changes settings. Chorus-added copies still use their existing Pop behavior.

Gravity Drop and Stagger Fade were not copied into Wall: the existing Drop / Impact effects already cover the former, and the latter is more meaningful as a separate group/Chorus choreography. Typewriter has no useful single-image analogue. The new Dissolve is a brief hazy image entrance rather than a particle simulation. Native OBS CEF performance remains unverified.

## Emote Wall: Collision motion path

**Wall → Movement → Motion path → Collision** is an opt-in physics path (`motion=collide` in a Wall source URL). Emotes travel with seeded momentum, bounce off each other's **rendered rectangular footprints** (rather than expensive alpha/pixel-perfect masks), and rebound from the OBS canvas edges. **Motion speed** changes their velocity; **Travel distance** applies only to the pre-existing looping CSS paths. The default Float **selection and distance/speed controls** remain unchanged; its CSS easing/path interpolation have been softly tuned as described above.

Collision uses one bounded animation-frame owner per Wall and only the outer sprite's independent CSS `translate` property. Existing one-shot entrances/exits and layered Material / Color Treatment / Edge Finish effects remain independently animated. Collision gives way to Constellation or [Recursive trails](wall-recursion.md) while that field is selected; switching paths removes physical offsets. Natural expiry freezes the last collision position until the separate exit finishes, whereas moderation, clear, and disposal remove immediately. Reduced-motion stops collision movement. Sprites are sized from their actual rendered proportions. A view-scoped ResizeObserver pool (shared with containment and Constellation) marks viewport and sprite geometry dirty; the physics loop reads dimensions only after invalidation or explicit relocation, and falls back to polling if ResizeObserver is unavailable. The manual Chromium check (`node tests/manual/wall-collision-geometry-smoke.mjs`) exercises 100 moving emotes, artwork/viewport resizing and cleanup, and asserts zero steady-state geometry reads. Crowded scenes may still temporarily overlap, and physical response is intentionally approximate rather than pixel-perfect. Native OBS CEF performance is not yet verified.

## Whole-message and wall natural exits

The matching **Chat → Animations → Message entrance** selector now offers six full-bubble adaptations of the earlier text animations: Blur Focus, Curtain Wipe, Glitch Split, Dissolve, Split Flap and Fold Collapse. They animate the complete message, including badges, emotes and background, without splitting graphemes. They use existing `enter` / `enterMs` URL and preset fields; letter entrances remain independently configurable.

Both **Chat → Animations → Message exit** and **Wall → Movement → Emote exit** now offer Blur Out, Curtain Close, Glitch Split, Dissolve, Split Flap and Fold Collapse. These use existing `exit` / `exitMs` and `wallExit` / `wallExitMs` fields. Each exit runs on natural expiry or applicable capacity eviction and keeps the item in place until its matching animation completes (or its bounded CEF fallback deadline). Moderation, clearing and disposal continue to detach original chat/emote content immediately. Wall exits affect complete layered alpha artwork, leaving ongoing paths and composite artwork treatments independently owned. No additional script animation loops, DOM fragments or timelines are added.

These are one-shot, image/message-level versions rather than word/letter animations; Typewriter, Stagger Fade, and Gravity Drop are omitted because whole-message versions either lose their purpose or duplicate existing Drop/Impact. For the separate **Letter exit** selector, an explicit non-None choice continues to override the whole-message exit during expiry, as it did before this expansion. Reduced-motion skips the visual effect. Native OBS CEF stress/performance remains a separate verification boundary.

## Events: final alert still exits

`eventDuration` sets display hold in seconds (default 6); after that deadline the card starts `eventExit` (default `fade`), regardless of whether another event is waiting. `eventExitMs` sets exit time in milliseconds (default 300, range 100–1500). Once the exit completes, the queue advances; if nothing remains, the OBS browser source is transparent. Arrivals during an exit queue normally. `eventMotionMs` sets the one-shot entrance duration (default 340, range 100–1500) and is hidden when the entrance is None. `eventAccent` and `eventFamily` change only the alert's color and typeface. Type and tier rules can replace the appearance, accent, typeface, entrance/exit choices and durations, or text size for one event kind or one provider subscription tier; see [event overrides](event-overrides.md). `eventExit=none` or reduced motion bypasses the exit. Clearing or disposing removes cards immediately and cancels both timers. The completion deadline is bounded so lost `animationend` events cannot strand alerts.

Example source URLs (illustrative parameters only):

- `chat.html?enter=wave&exit=twist&letterEnter=spring&letterExit=flip`
- `wall.html?wallEnter=spring&wallExit=flip`
- `events.html?eventMotion=flip&eventExit=fade&eventExitMs=300`

Animations are implemented in `src/chat-motion.css`, `src/wall-motion.css` and `src/events.css`, with their existing lifecycle owners in `src/chat-motion.ts`, `src/wall-motion.ts` and `src/events.ts`. Keeping these owners separate avoids conflicting transforms and prevents event animations from changing chat or wall admission semantics. Actual OBS CEF behavior and stress performance remain unverified.

## Recursive trails

Choose **Wall → Movement → Interactive field → Recursive trails** for
spinning, flying emote heads and their recursively transformed image
history. Motion speed and Travel distance control flight and swirl; the
Recursive trails section exposes feedback controls. The effect is off by
default, and uses the existing artwork rather than creating new provider
requests. See [the complete guide](wall-recursion.md).

## Aperture, diagonal and rubber-stamp collection — December 7, 2026

Three matching entrance/exit families are selectable independently for full
Chat messages, Wall emotes, Events alerts and persistent widgets:

| Entrance | Exit | Character |
| --- | --- | --- |
| Iris Open | Iris Close | Centered expanding or contracting circular aperture |
| Diagonal Reveal | Diagonal Wipe | Angled cut across the complete visual |
| Rubber Stamp | Rubber Peel | Stretch, squash and settle; compress then spring upward on release |

Chat's letter entrance and exit pickers also offer **Domino** (pivot each
grapheme in sequence) and **Elastic** (staggered stretch and recoil). The
existing letter cap, timing, wrapping and last-grapheme exit lifecycle apply.

Wall Motion path adds **Figure Eight**, **Pendulum**, and **Zigzag**. These
use seeded phase, existing motion speed and distance, and path-aware placement
margins and safe-zone handling. The looping outer path remains independent of
the inner one-shot emote animation. No new JavaScript timer, frame loop, DOM
layer, dependency or setting key is introduced. Existing defaults are unchanged.
The iris/diagonal animations use transient CSS clipping; like other visual
filters, these are not a guarantee of hardware composition on every renderer.
Reduced motion suppresses the new paths and one-shot effects.

Examples:

- `chat.html?enter=rubber-stamp&exit=rubber-peel&letterEnter=domino`
- `wall.html?motion=figure-eight&wallEnter=iris-open&wallExit=iris-close`
- `events.html?eventMotion=diagonal-reveal&eventExit=diagonal-wipe&widgetMotion=rubber-stamp`

Verification: 1,214 automated tests across 247 files, typecheck, production,
Pages and portable builds. Built Chromium source smoke samples actual CSS
animation timelines, matching natural exits, independent Wall paths, letter
entrances, Hype Train widget motion and reduced-motion fallback. Native OBS
CEF and sustained-load performance are not qualified by this pass.


## Physical Wall motion

In Wall → Movement → Motion path, choose **Gravity & bounce** to let emotes fall, rebound and settle, or **Fling & stick (toward viewer)** to rush forward in depth toward the camera, squash against the lens, cling briefly and slide down the foreground. Choose **Fling & stick (away from viewer)** to reverse Z: emotes start in the foreground, shoot into the scene, shrink, stick to the distant plane and slide down. These are physical paths for ordinary emotes, not event-triggered spectacles. Motion speed controls their pace; Travel distance applies to looping nonphysical paths. Spawn, lifetime, capacity, artwork styling, entrance/exit and camera exclusion remain independent controls. Reduced motion disables physical movement.

Examples: `wall.html?motion=gravity&spawn=top` or `wall.html?motion=fling-stick&speed=1.5` or `wall.html?motion=fling-away&speed=1.5`.


### Custom depth motion

Choose **Wall → Movement → Motion path → Custom depth motion** to combine
trajectory, depth direction, motion material, travel pacing, contact timing and resting behavior independently.
The starting combination is Corkscrew, Toward, Rubber, Stick at the default
1× motion speed.

- **Trajectory:** Straight travels directly along depth; Corkscrew follows a
  tapered two-turn helix that converges on the impact point. Arc sweeps upward; Zigzag oscillates laterally.
- **Depth direction:** Toward travels to the foreground; Away recedes into the
  distant plane.
- **Motion material:** Rigid preserves shape; Rubber adds a small flight stretch
  and damped squash-and-stretch at impact. Gelatin stretches and wobbles after contact, even when resting; Clay retains its flattened shape; Crumpled Paper flutters during flight and retains a smaller, folded-looking footprint. The three new materials also have distinct rebound envelopes when Bounce is chosen. They deform the whole artwork with scale, and optional Surface deformation adds nonlinear image displacement; artwork material, color and edge finish remain separate.
- **Impact behavior:** Stick briefly holds then slides downward. Bounce rebounds
  along depth with diminishing amplitude and settles at the impact plane.
- **Travel duration and pacing:** 0 ms selects the path’s automatic duration; otherwise choose up to 3000 ms. Linear, Accelerate, Decelerate and Smooth control depth progress.
- **Contact duration:** 0–2000 ms for Stick (default 360 ms). Bounce retains its damped recovery.
- **After impact:** Auto preserves the original behavior, Adhere holds at the contact point, and Slide falls down the plane even after Bounce. The speed multiplier applies to physical phases.

Use **Motion recipe** in the Movement panel to apply Rubber Meteor, Sticker Bomb, Arcade Ricochet, Deep Space, Jelly Drop, Clay Splat or Paper Ball in one undoable edit. Recipes change only motion and entrance/exit settings, and turn off the incompatible interactive field. They retain artwork, admission, size, lifetime and capacity. Short lifetimes can interrupt a sequence. All controls remain editable and can be saved as a custom Wall preset.

Changes apply to the existing emotes without replacing their artwork. The
custom path respects the wall's exclusion region, lifetime, capacity and
reduced-motion preference. A reserved region or small viewport can constrain
the apparent trajectory. Interactive fields replace ordinary individual motion when selected. The travel-distance control is not used by
this path. Event-triggered spectacles have separate settings.

Examples: `wall.html?motion=custom` for the starting combination;
`wall.html?motion=custom&wallMotionPath=straight&wallDepthDirection=away&wallMotionMaterial=rigid&wallImpact=bounce`
for the reverse rigid rebound combination.


### Interactive physical fields

In **Wall → Movement → Interactive field**, choose **Magnetic attraction** to draw nearby emotes together, **Repulsion** to push them apart, **Vortex** to swirl clockwise around the stage center with local interactions, or **Liquid-like cohesion** to form loose clusters with damping and short-range spacing. Cohesion keeps each emote as a separate body; it is not a fluid or metaball renderer.

Field strength adjusts force; Neighbor radius sets the maximum local interaction distance in pixels. Vortex also applies a central force regardless of the neighbor radius. Motion speed scales the simulation. These fields replace the selected individual motion, including Custom depth; setting the field to None restores that selection. Entrance, exit, artwork, moderation, capacity, lifetime and exclusion region stay independent. Reduced motion disables physics. A center-X sweep checks at most 48 subsequent candidates per emote; dense crowds approximate local interactions. Existing collision resolution still runs, so these limits are not a measured performance guarantee.

Example: `wall.html?wallField=cohesion&wallFieldStrength=1.5&wallFieldRadius=300`.


### Environmental forces

Collision, Gravity & bounce and the four interactive physical fields support **Wind**, **Extra gravity**, and optional **Raid shockwave** in Movement. Wind is signed horizontal acceleration; Extra gravity adds signed vertical acceleration to the selected mode (including its existing gravity, if any). Both default to zero. Motion speed scales acceleration and the shockwave impulse. These controls are inactive in CSS paths, lens/depth motion, Constellation and Recursive trails unless a physical field is selected.

Enable Raid shockwave to push current emotes radially outward from the stage center after a normalized live raid. Strength controls the impulse, not the number of raid viewers. Duplicate IDs and replay are ignored, with a 2.5-second cooldown; an empty, hidden or reduced-motion wall does not queue a future blast. Test raid shockwave in Studio sends a synthetic raid to the non-live Wall preview only. No new images, audio, or chat messages are created. Existing bounds, exclusion and capacity still apply.

Example: `wall.html?wallField=cohesion&wallWind=180&wallGravity=-240&wallRaidShockwave=1&wallShockwaveStrength=1.5`.


### Impact-driven surface deformation

Set **Surface deformation** in Custom depth motion with Gelatin, Clay or Crumpled Paper. Gelatin develops smooth ripples that relax after impact; Clay retains subtle broad distortion; Paper develops finer, persistent crumple-like warping. This is a nonlinear SVG image displacement of the complete layered artwork, not a 3D mesh, physically simulated folds, or a new artwork style. Four discrete intensity levels follow the existing physical phase. The effect is opt-in (0% by default), and the Jelly Drop, Clay Splat and Paper Ball recipes enable it. A single four-filter bank serves each wall, with at most 24 simultaneously warped emotes; other emotes retain their existing squash and stretch. Filter effects can extend beyond the sprite rectangle; the existing wall exclusion clip remains in effect. Reduced motion, switching away from Custom depth or disabling the effect removes the filter bank. No extra animation loop or image decoding is introduced.


### Cinematic depth optics

In Custom depth motion, **Depth of field** softens emotes away from the adjustable **Focus plane** (0% distant to 100% foreground). **Depth lighting** reduces distant brightness and saturation and gently brightens the foreground. **Motion softness** uses projected translation and size changes to estimate screen-space speed; it adds bounded, isotropic blur, not directional shutter integration. Resting art loses motion softness but can remain defocused. All three strengths default to zero and are independent of the motion material, surface deformation and motion recipes. Changes to optical controls do not relaunch emotes. Up to 24 emotes per wall receive optics at once; other emotes retain existing appearance. Optical blur can extend outside the projected rectangle; the existing exclusion clip still applies. These are screen-space filters, not physically based lighting or a full 3D renderer. No new animation loop is introduced.

Example: `wall.html?motion=custom&wallDepthBlur=75&wallFocusPlane=85&wallDepthLight=50&wallMotionBlur=65`.


## Shared finite visual transitions

Chat message, Wall emote, Events alert and persistent widget entrance/exit selectors share the canonical keyframes in `src/shared-visual-motion.css` and the catalog in `src/shared-visual-motion.ts`. The nine shared entrances are Iris Open, Diagonal Reveal, Rubber Stamp, Color Bloom, Prism Reveal, Pigment Wash, Soft Land, Wave and Twist. The eight shared exits are Iris Close, Diagonal Wipe, Rubber Peel, Color Drain, Prism Dissolve, Afterglow, Wave and Twist.

Chat now exposes the three color entrances and three color exits previously available to Wall and Events; Wall now exposes Soft Land, Wave and Twist entrances plus Wave and Twist exits. Existing settings keys, effect IDs, defaults and per-view timings stay intact. Each renderer retains ownership of admission, layout and cleanup, including natural expiry and immediate moderation. Letter motion, physical paths, fragments and avatar locomotion are intentionally distinct. Avatar creatures use one canvas renderer: a compatible per-creature effect requires a canvas adapter, rather than applying a CSS animation to the entire canvas. New effects should first be evaluated for reuse across compatible surfaces.
