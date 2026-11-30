# Boiling Ink wall material

The opt-in Boiling Ink material combines with existing wall color, finish
and motion settings, including portable URLs. Four immutable SVG filters
are scoped to each wall, with a single 125ms timer only while the wall is
intersecting, connected and visible. Reduced motion and unsupported
IntersectionObserver use the static pose. Style switches and disposal
release the observer, listener, timer and filter nodes. Decorative resources
are out of flow, hidden from accessibility and noninteractive. Existing
layered emotes and defaults are retained.

This reuses filters; browsers may still repaint each application. No cache
or battery-saving percentage is claimed. Visibility gating is per wall,
not per individual sprite.

Verification: 846 tests, typecheck, production build and
node tests/manual/wall-boiling-ink-smoke.mjs: actual Chromium image pixels,
reduced-motion restoration, offscreen pause/resume, style switch and cleanup.
Native OBS CEF/Safari remain unverified.
