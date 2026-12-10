# Native public chat feeds

Chatterino12 can supply Twitch, Kick, YouTube and TikTok chat through
its existing local read-only event bridge. In Chatterino12's OBS
integration settings, explicitly share the rooms and enable the
local overlay stream and automatic discovery. Optionally enable the
channel-name catalog to see them in Overlay Kit Studio. The catalog
does not establish live provider health.

Select a shared room in Studio, or enter its matching platform and
name. YouTube video and UC IDs are case-sensitive; @handles are
lowercased. TikTok creator names are lowercase with an optional @
prefix. Normal browser-source URLs use auto discovery; Chatterino-only
never falls back to direct chat. On browser-only builds TikTok and
YouTube handles/channel IDs require the native reader; video IDs can
still use the existing direct YouTube Data API path in auto mode.
Choose Chatterino-only to avoid that fallback. Hosted relay behavior
is unchanged. For local HTML, YouTube and TikTok require a matching
explicit paired native grant. Keep paired files private.

Native public-provider messages, paid messages and exact deletion
targets use the same presentation projection as other chat feeds.
YouTube paid messages also retain their social signal. Public
artwork is restricted to approved HTTPS CDN URLs without query
parameters; the native provider has already rejected unsupported
artwork. No raw provider payload or account credentials are required.

Verification: RED/GREEN scope and projection tests, 1,217 tests
across 247 files, typecheck and production/Pages builds. Run
`node tests/manual/public-native-catalog-smoke.mjs` after the Pages
build with a sibling Chatterino12 source checkout (or CHATTERINO_ROOT).
It starts an isolated fixture using the real Qt ChatEventStream on
5220 and the actual Pages build on 5219, tests Studio discovery,
both chat rows, fixture image decoding and scoped moderation.
Ports must be free. No user profile or provider network is used.
Paired HTML export is unit-tested; native CEF and real live artwork
are not independently qualified in this checkpoint.
