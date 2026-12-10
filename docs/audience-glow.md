# Audience glow

Wall → Artwork → Audience glow (URL `audienceGlow=1`) adds a soft
alpha-aware glow to existing emote artwork driven by Timeline Crowd
Conductor. Pair the wall to the appropriate shared Chatterino channel
using the existing native source controls, select the effect, and arm
Crowd Conductor in OBS. No independent chat connection or extra
authorization is required. The effect is off by default, preserving the
appearance of existing URLs and presets.

Only the named scoped native SSE observation is consumed. Version, room,
level, participant count, session and producer timestamp are validated;
old/future/foreign or malformed packets are rejected. The observation is
not sent to chat admission, replay or trigger automation. One expiry
timer and one CSS custom property per wall, no additional rendering loop,
artwork clone, or filter resource. The existing Material × Color × Edge
Finish chain remains intact. Missing/idle input is neutral; source removal,
disconnect, disable and page disposal clear the effect. The original
750 ms deadline is preserved, not renewed at packet arrival.

Native verification uses the real Timeline and Chatterino modules with
synthetic chat bridge events (28/28 checks on staged and installed
binaries). A separate real Chromium test uses a controlled compatible
loopback SSE stream and confirms the existing Cut Paper filter, appended
glow, cross-room/stale rejection, expiry, retained artwork and cleanup.
Full Overlay Kit suite 1158 tests in 234 files; TypeScript and production
build passed. Native OBS CEF glow rendering, live authenticated providers,
and GPU performance remain unqualified. No Pages deployment performed.
