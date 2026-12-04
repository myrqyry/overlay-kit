# Readable chat pacing

Chat → Capacity → **Readable message pace** controls the maximum admission rate for ordinary chat messages, from 1 to 30 per second. Zero (the default) disables sampling and preserves existing behavior. The setting is scoped to Chat and round-trips through presets and source URLs.

The feed admits the first ordinary message immediately, then samples excess ordinary arrivals until the next interval (1,000 ms divided by the selected rate). Quiet chat passes without delay. This is live display sampling, not a delayed queue: skipped rows are not retained or replayed. A busy source therefore cannot accumulate a stale backlog, and the sampler needs only one timestamp, no extra timers.

Priority messages bypass the ordinary rate and do not consume its allowance:

- Replies, highlighted messages, custom reward messages, and messages from normalized broadcaster or moderator roles.
- Mentions of the message's own known channel handle (structured mentions or exact plain-text @handles).
- Paid cheers with explicit positive Bits evidence, even when artwork filtering replaces the emote with text.

This is presentation priority, not authorization. Existing ignore lists, command/emote-only display filters, repeat policy, and capacity/overflow behavior still apply. A mention of another account is not automatically a broadcaster mention. Sources without usable channel handles do not get inferred mention priority.

Authorized commands are evaluated before display sampling. Moderation events never pass through the sampler; delete, user-clear, source-clear and full-clear remain immediate. Changing the pace resets the admission interval without replacing mounted rows. Full clear resets it too. The rate is per Chat feed, across its connected sources; it does not affect wall, avatar or alert delivery. It is a ceiling for ordinary admissions, not a cap on priority messages or a guarantee of a particular frame rate.

## Verification

The deterministic feed tests exercise pacing, priority bypass, moderation, configuration and URL scope. The real Chromium Studio fixture sends a synchronous burst of 80 ordinary messages at a one-per-second setting and eight priority messages. One ordinary row and all eight priority rows render; paid-cheer priority survives static-artwork filtering. Subsequent traffic resumes without a backlog, disabling the setting restores immediate admission, and the actual moderation dispatcher clears mounted rows. The independent source receives no preview traffic. Native OBS CEF and live-provider traffic are not tested by this fixture.
