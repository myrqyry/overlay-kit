# Local moderator pin commands

Events sources can optionally render a local pinned announcement when native platform pin state is unavailable. This is a source-local presentation fallback, not a platform pin API, bot command listener or permission change.

## Enable

In Events → Presentation, enable both **Pinned message widget** and **Local moderator pin commands**. The corresponding source parameters are `pinnedMessage=1&localPins=1`. Both controls default off. Sources without the additional local option continue to show only supported native pin observations.

An identified moderator, broadcaster or owner with an explicit normalized staff role can send:

```text
!pin Next community game starts in 10 minutes!
!unpin
```

Commands are case-insensitive exact leading tokens. Pin text must be nonempty and at most 500 characters (UTF-16 units). Text and mention fragments are accepted, not provider emotes or media attachments. Text is rendered safely; the existing Unicode emoji presentation setting may still apply. A username and stable normalized message ID are required. Decorative badges, VIP/subscriber status alone, display names, replayed messages, generic bridge messages and unknown source identities do not authorize commands. Twitch, Kick, YouTube and TikTok are supported when the active transport supplies the necessary normalized evidence. YouTube video IDs preserve case.

## Authority and lifetime

Local pins are stored separately from native observations in the existing pin state owner. Each source room may have one local pin. The card is labeled Local pin, attributed to the issuing moderator, and expires after five minutes from local receipt. A new accepted pin replaces the previous local pin; an exact unpin removes only the local pin. A one-second per-room set cooldown limits rapid replacement, while unpin is immediate. The command ID is deduplicated in a bounded 512-entry session cache, including commands refused during cooldown or native precedence. Very old IDs can eventually be evicted.

A currently observed native pin prevents local pin creation. An accepted native set supersedes and discards an existing local pin; native unpin or expiry never restores it. This does not claim to know whether an unobserved provider-side pin exists. No local command is transmitted to the provider or represented as a native social signal.

Matching command deletion, user moderation, room clearing, source removal/disconnect, relay widget snapshot replacement or disabling either option removes local pins. Native state continues to follow its original rules. Up to eight local pins are retained independently of the original eight native pins (one visible card per room). Local set cooldowns retain at most 64 room entries. Local state is not persisted, sent to other browser sources, or restored after reload. The existing widget expiry timer, countdown, materials and compact/dimming presentation are reused; there is no new connection, chat history cache or scheduler.

## Qualification

All 1,099 tests across 213 files passed at four workers, plus TypeScript, normal/hosted, Pages and portable builds. The existing native inline artwork browser smoke also passed. Four regression tests initially failed before implementation, then passed alongside the three existing native pin tests. Actual Chromium Events sources with controlled normalized WebSocket messages verified default-off behavior, explicit roles, literal HTML-like text, countdown, replay/bridge rejection, native precedence, no local unpin of native state, no resurrection, YouTube and TikTok separation, scoped moderation, disconnect cleanup and Studio URL serialization.

Actual provider staff role delivery, native OBS CEF and cross-document synchronization are not established by this test. An active transport that omits staff roles cannot authorize the fallback.
