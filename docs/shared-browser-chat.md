# Shared browser chat

GitHub Pages automatically shares public Twitch/Kick connections when the
browser supports SharedWorker. No special query parameter or external
program is needed. Set `sharedChat=0` on an individual source or studio URL
to use an independent direct connection. Normal hosted deployments remain
opt-in with `sharedChat=1`; local authenticated relays are unchanged.
The existing studio-to-preview path is unchanged. Explicit per-page flags
are not inherited by generated source links.

A separate Vite-built SharedWorker owns normalized provider/channel
subscriptions and runs the same browser-direct mixer. Each client has one
MessagePort per subscription, one minute renewals, a ten-minute lease,
and explicit disposal. The worker caps active subscribers at 128 and
closes the provider connection when the final subscription expires or
leaves. Late subscribers receive the latest status and bounded current
widget snapshots marked replay, not previous chat messages or alerts by default.
An explicit recent-chat option is described below.
Observed Kick reward definitions are also hydrated as replay-only catalog
metadata (ID, title, cost, observation time), never as old redemptions. No
actor, user input or redemption ID is retained in that catalog. The editor
can configure a reward trigger immediately after joining an active worker.
Source removal and broadcast-state reset discard the relevant catalog.
On Kick reconnect, unconfirmed pins/polls are discarded; last-reported
stream state is retained until fresh evidence or terminal disconnection. Startup errors, a 15-second startup deadline,
message errors, or missed renewal acknowledgements fall back to the
previous direct path. Closing a page uses existing pagehide disposal;
a crashed page can leave a connection alive until lease expiry.

Separate origins, browser profiles and browser storage partitions cannot
share a worker. The browser may terminate the worker independently, and
long-suspended clients can expire. The worker has no localStorage;
existing emote caching falls back to memory. Manual reconnect of one
subscriber does not force a provider disconnect for other subscribers.
Local relay OAuth connections never use this worker. Configured Pages builds also support optional authenticated Twitch accounts, described below.
The cache contains only observed current state within the worker lifetime;
it is not an authoritative provider history.

## Optional recent chat recovery

Append `&recentChat=1` to a standalone Chat browser-source URL using the
shared browser connection (Pages defaults to sharing; Vercel-hosted
browser-direct sources also need `sharedChat=1`). This is a URL-only,
default-off option; it is not inherited from the studio, or applied to
Wall, Avatars, Events, or embedded previews.

Only an anonymous public Twitch/Kick worker session with at least one
opted-in subscriber retains chat. It holds at most 20 normalized messages
from the previous 60 seconds of receipt time, in memory. There is no
provider history request, local storage, disk file, or server-side
retention added. An age prune runs every five seconds while the cache
exists; snapshots enforce the exact age limit. Moderation deletes,
user/source clears and late identity patches update the retained rows.
The cache is discarded on a connection interruption or when the last
opted-in subscriber leaves. Credentialed sessions are excluded.

A later opted-in Chat source joining the same active worker receives a
moderation-filtered snapshot marked as replay before new messages.
Recovered messages still pass display filters but do not execute chat
commands. Social alerts are not recovered. Normal subscribers get no
message snapshot. A new worker, a first opted-in subscriber, a separate
browser/profile, a direct-connection fallback, or portable single-file
runtime cannot recover old messages through this mechanism. This does
not fetch missing provider history, change the existing local relay
replay, or guarantee a recovery after the last opted-in page closes.
Recovered rows use the configured normal chat presentation and lifetime
on admission, not a reconstruction of an earlier animation phase.

Qualification: actual built Pages worker + source pages in Chromium,
with synthetic upstream IRC/HTTP boundaries, demonstrated one connection,
late recovery, moderation deletion, inert replayed commands, ordinary
subscriber isolation and last-opt-in cleanup. The unit tests cover
count/age bounds, late badge patches, interrupted sessions and credential
isolation. Native OBS and a real provider session were not separately
tested for this option.

## Experimental YouTube polling

The browser-only Pages build exposes an experimental sharing checkbox in
Accounts → YouTube and youtube-setup.html. The preference is off by
default and stored independently of the API key per browser profile.
Enabling it applies to ordinary source URLs automatically. Active YouTube
sources reconnect when the setting changes, including other open documents
in the same profile. Existing explicit `sharedYouTube=1` overrides remain;
`sharedYouTube=0` and `sharedChat=0` opt out for an individual document.
An explicit saved key is still required. Normal hosted YouTube/TikTok
relays and default direct YouTube routing are unchanged.

One worker session is scoped to a case-sensitive video ID and SHA-256 key
fingerprint. A private per-subscription MessagePort carries the key only at
startup; it is not written by the worker, broadcast, included in source
URLs, exported, or sent to an application server. Google requests use the
existing header-only key path and retain the polling cursor, minimum
10-second interval, provider interval/backoff and initial-history policy.
Late subscribers receive only current observed poll state, not chat or alerts.
A key change disposes old sessions, and setup broadcasts only the revoked
key fingerprint so abandoned ports can be stopped too. Active clients
also check the current stored key before renewal; a three-minute lease
bounds abandoned readers if revocation cannot be delivered. Revocation
does not start a second reader with the old key. Browser profiles and
storage partitions remain isolated. A startup failure falls back to the
ordinary browser reader; API/permission errors are not treated as worker
startup errors and do not automatically retry through a second reader.

The cross-origin network fixture verifies the browser supplies the
application origin as Referer/Origin and only uses the key header, but
does not establish acceptance by Google with a real website-restricted
key. Keep this experimental opt-in until real restricted-key requests
and native OBS persistence across process restarts are verified. Never use an unrestricted key.

## Optional authenticated Twitch accounts

A dedicated Twitch setup/callback page and Accounts link now provide the
configured Pages build's implicit OAuth flow. State is random, expires
after five minutes, is consumed once, and is bound to the latest browser
authorization attempt. The callback removes the token fragment before
network validation; only the registered public client ID, validated owner,
required read permission and finite expiry are accepted. Sign-out cancels
pending validation, clears the local grant and requests official Twitch
token revocation. Cross-document storage notifications reconnect active
Twitch sources, and fingerprint-only revocation messages close matching
worker sessions and prevent stale port startup for a bounded interval.
There is no client secret, refresh token, URL credential or portable
credential export.

The explicit setup action persists an access token in localStorage so
independent overlay documents can use it. This is an important trust
decision: scripts on the whole origin (including other GitHub Pages
projects on that origin) can read it. A dedicated origin is preferable
before public enablement. The setup page explains this and warns against
shared browser profiles. This is not a secure vault and does not isolate
same-origin scripts. Implicit access tokens eventually require sign-in
again; no silent refresh is implemented.

Ordinary source URLs select the authenticated transport only for the
authorized broadcaster, in a configured Pages build with shared workers.
Anonymous chat remains independent for other channels and is used when
the worker is unavailable; no second authenticated socket is opened as
fallback. Existing sharedChat=0 remains a direct anonymous opt-out. A
registered public client ID is required in both the UI and worker; CI
reads TWITCH_PUBLIC_CLIENT_ID as a repository variable, never a secret.
Unconfigured builds hide the sign-in action and reject authenticated ports.
Register the exact deployed twitch-setup.html callback URL for your origin; review the origin-wide storage trust boundary first.

## Document connection lifecycle

The editor and independent overlay documents now use
`src/preferred-source-session.ts` for source membership, packet delivery,
provider-scoped credential-change reconnects and disposal. Parent-owned
previews consume the parent adapter without starting readers or registering
credential watchers. Hosted mode does not subscribe to browser-account
changes. Reconnects retain the existing per-source generation guard and
editor preview notification ordering. The shared worker protocol,
credential storage, routing and fallback policies are unchanged.

Three focused lifecycle tests and the full 802-test suite (154 files)
passed, together with typecheck, Pages/normal/portable builds, real Twitch
shared-worker/fallback smoke, YouTube and Kick fixtures, and configured
Twitch account/worker fixtures. The default unconfigured build was restored
and its authorization rejection verified. No new real credentials, native
OBS qualification, dependencies, or deployment.

## Shared broadcast-state transition policy

`src/broadcast-state-policy.ts` now defines source identity, room-specific
connection-state selection, widget retention and relay snapshot membership.
The relay cache, shared worker, editor catalog and overlay renderer reuse
this policy. A connected source retains current widgets; Twitch retains
rehydratable state through a transport gap; Kick and YouTube invalidate
volatile polls/pins but retain last reported stream state. Terminal states
clear widgets. Explicit source removal clears catalog membership; the
editor/worker retain observed reward definitions while a source remains
selected, including an error, as before. The relay removes terminal
sources from its authoritative membership.

Explicit broadcast-state resets now preserve case-sensitive YouTube IDs
and clear only the named source; non-Twitch resets no longer clear a
similarly named Twitch hype train. The cache accepts YouTube reset
signals, and ignores incomplete signals without an event. No provider
wire protocol, account behavior, dependencies or rendering architecture
changed.

Four new policy tests; all 806 tests across 155 files passed. Typecheck,
normal/Pages/portable builds, the actual built Pages Kick widget/reward
fixture, shared YouTube fixture and local relay Twitch final-state
browser fixture passed. Real authenticated delivery, native OBS and a
new live anonymous provider smoke were not requalified in this pass.

## Authorized Twitch pinned messages

Events → Presentation → Pinned message widget (`pinnedMessage=1`)
accepts native Kick pin events and authorized Twitch current-state
observations. The existing explicit Twitch broadcaster sign-in now
requests the read-only `moderator:read:chat_messages` scope. Users with
older grants must sign out and authorize again to acquire this scope.
Ordinary anonymous chat has no additional permission or polling request.
The local relay's explicit broadcaster authorization also requests the
scope. No pin, unpin, chat-send or moderation write operation is added.

Chatbus starts the observer only for an authenticated broadcaster's own
room after EventSub is connected and the scope is confirmed. It reads
the official Helix endpoint immediately and subsequently every 30
seconds; failed reads back off to 60/120 seconds. The shared worker
owns one observer per authenticated room/session, not per overlay
widget. An authoritative empty observation clears a previously observed
pin. Deleted messages clear matching pins immediately, with bounded
tombstones preventing stale in-flight observations from resurrecting
them. A failed read is not an unpin. Twitch pin display and late-join
replay have a 90-second freshness lease, shortened by any provider
expiry, renewed on successful reads; Kick expiry behavior is unchanged.
Pins clear on disconnect and reconnect re-observes current state.
Plain text is rendered safely, and refresh of an identical observation
does not replace the existing card content.

The GitHub Pages browser authorization feature still requires a
configured public Twitch client ID and a registered callback URL; the
unconfigured build remains anonymous. Portable standalone HTML does
not support broadcaster account authorization. No new external relay
or bundled provider artwork is needed.

Qualification: Chatbus unit tests for sequential polling, backoff, empty
observations, deletion and canceled reads; Overlay tests for independent
provider state, freshness and explicit read permissions. Actual configured
Pages build with synthetic Twitch OAuth, Helix and EventSub boundaries
passed the existing shared-worker/account smoke, including two Events
pages, a single initial pin read shared by ports, public subscriber
isolation, immediate deletion in both pages and cross-document sign-out.
No real Twitch consent, live authenticated pin response or native OBS
test was performed. The 30-second polling cadence is covered by fake-time
unit tests, not a timed real-provider browser session.

## Custom Twitch Power-up definitions

The existing explicit broadcaster-events connection with bits:read now
hydrates the official custom Power-up catalog once at startup (up to 50
definitions), alongside the channel-point reward catalog. The reward
picker's Load rewards action shows custom Power-up definitions, prices
in Bits (not channel points), disabled/paused/out-of-stock flags, and
allows an exact reward-ID effect rule. Availability flags are observations
at hydration, not a continuously refreshed store inventory. No definition
is treated as a redemption, and no spending measurement or alert is
generated. Authenticated late worker subscribers receive only sanitized
definitions, not user input or purchase history; anonymous subscribers
do not receive this catalog. No extra OAuth scope or artwork is required.

Qualified with mocked Helix responses, regression tests and the actual
configured Pages worker/editor: one catalog request shared across ports,
the Spark fixture label showed 250 Bits and paused, and the editor
generated its exact-ID pulse rule. No real authenticated provider call
or OBS retest. Source: Twitch official Bits API reference,
https://dev.twitch.tv/docs/api/reference/bits#get-custom-power-up
(accessed 2026-11-29).
