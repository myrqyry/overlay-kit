# Broadcast safe areas

Each source has independent **Broadcast safe area** and **Extra bottom clearance** controls (Chat Layout, Wall Placement, Avatars Behavior, Events Presentation).

- Off: no safe-area margin (default).
- Action-safe: reserve 5% of source width on each horizontal edge and 5% of source height on each vertical edge.
- Title-safe: reserve 10% on each edge.
- Extra bottom clearance: add 0–30% of source height to the bottom margin, including when the preset is Off. The maximum combined bottom margin is 40%.

For a full-canvas 1920 × 1080 source, title-safe with 15% extra bottom clearance reserves 192 px on each side, 108 px at the top, and 270 px at the bottom, leaving a 1536 × 702 content region. The overlay root and trigger surface share this inset; the original source size and placement in OBS do not change. Chat layout padding and alert/widget padding still apply within it. Wall collisions, constellation and trail geometry use the smaller root, and the optional Wall camera/HUD exclusion rectangle is now relative to that usable region. Avatars draw into the smaller canvas. Events alerts and persistent widgets inherit the inner layout. Overflow is clipped at the safe-area boundary; a crowded or very small source can therefore clip content, rather than guarantee every item fits.

These are user-defined production guides, not automatically detected Twitch/YouTube player controls or caption dimensions. Reserve enough clearance for the actual target and use full-canvas browser sources if the intended margins are scene-relative. Each control round-trips through source URLs, presets and profiles. Composite and independent Studio previews display the actual source layout; turning both controls off restores the default geometry.

## Qualification

Three new deterministic tests cover normalization, independent view URLs and control registration, and default restoration. Real Chromium Studio controls emitted the configured Wall source URL and updated the retained preview without changing an independent source. At 600 × 400, title-safe plus 15% clearance yielded the expected 480 × 260 root at (60,40) for all four views. Alpha-channel screenshot checks verified transparent reserved regions and visible content inside on Chat, Wall, Avatars and Events. Wall resize and simultaneous exclusion rectangle also passed. All 946 tests in 181 files, TypeScript, local/hosted and Pages/portable builds passed. Native OBS CEF, real mobile-player chrome and live provider traffic remain untested.
