# Local now playing

Linux MPRIS is an opt-in local metadata provider. Requires the desktop user's
session D-Bus, /usr/bin/python3 and PyGObject (Gio). No music-service OAuth,
additional socket, playback controls, or cloud relay. Start the local host:

    OVERLAY_SYSTEM_MEDIA=1 pnpm live

Open the printed Now playing setup URL (default
http://127.0.0.1:5219/now-playing.html?setup=1), choose Automatic or a specific
player, Glass/Minimal/Solid, accent, artwork, paused-track and progress preferences.
Copy the source URL into an OBS browser source (600 × 180 suggested).
The source is transparent when no eligible track is available. Only the local
server build includes the page; the portable/Pages build does not.

The read-only GET /api/system-media is disabled by default; it validates
loopback Host/origin, returns a version-1 bounded projection, coalesces
concurrent reads, and caches for one second. It omits raw media/art URLs,
credentials and paths. Polling runs only while a source or setup page exists.
Automatic selection favors Playing, then Paused, with stable tie selection;
explicit selection never substitutes another player. Position is the latest
reported sample, not a hardware-clock estimate. Stopped/missing tracks,
unavailable APIs and invalid snapshots clear the display.

Desktop media metadata is private until you explicitly enable the local host
and put the widget in a scene. Media apps must advertise MPRIS on that session
bus. Optional Pillow support (python3-pil) reads local artwork from the desktop
cache (XDG_CACHE_HOME or ~/.cache). Only user-owned regular JPEG/PNG/WebP
files inside that directory, without symlink traversal, are admitted. At
most four active players get artwork per snapshot; inputs are capped at
4 MiB and 16 million pixels, output is a freshly encoded JPEG no larger
than 192 × 192 and 32 KiB. No remote fetching or original artwork URLs.
Unsupported/missing art leaves a text-only widget. Windows GSMTC, native
streaming source metadata and stage/editor preset integration remain open.

Tests: pnpm exec vitest run tests/system-media.test.ts tests/now-playing.test.ts;
 /usr/bin/python3 tests/manual/system-media-mpris-smoke.py;
 /usr/bin/python3 tests/manual/system-media-artwork-test.py;
 after local build, dbus-run-session -- pnpm exec tsx tests/manual/now-playing-smoke.mjs.
The browser smoke uses a private D-Bus fixture, not Spotify or actual music
playback. NOW_PLAYING_BUILD can point to a disposable built output.
