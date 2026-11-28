# Kick official API credentials and local sign-in

## Verified implementation boundary

Chatbus supports the official Kick OAuth 2.1 authorization code grant with
S256 PKCE, single-use state ownership in Overlay Kit, refresh-token exchange,
and the Kick **app access token** client-credentials grant. The latter is a
server-only primitive, not a token to place in a browser or OBS source URL.

The loopback-only Overlay Kit relay loads the Kick Client ID and Secret from
the owning Linux user's private `~/.config/chatbus/kick-app.json` (mode 0600)
and enables the existing **Sign in / Sign out** button when Kick is selected.
The file must be owner-owned and inaccessible to group/other users. No client
secret is returned by `/api/oauth/status`, included in a preview URL, or
written to the Git repository.

The registered redirect URI is
`http://localhost:5219/api/oauth/callback` for the default local relay port.
On successful state-validated callback, the browser returns to
`http://127.0.0.1:5219/` so its existing same-origin live connection continues
working. If using a different port, the Kick developer app redirect registration
must be updated to match.

Kick sign-in requests only `user:read`, `channel:read`, and
`events:subscribe`. Tokens are persisted by the existing local-only OAuth
manager to ignored `.oauth-accounts.json` with mode 0600. Kick account
connection does **not** automatically replace the read-only, anonymous Kick
realtime source; login and reconnecting chat are independent.

## Still open: official event delivery

Kick's official `chat.message.sent`, follow, subscription and gift events
arrive at a publicly reachable HTTPS **webhook** configured in the Kick
developer portal, not over the OAuth callback. The existing app has webhooks
disabled. Do not enable it without a receiving endpoint that verifies Kick's
public-key signature on the exact raw body, authenticates the event identity,
deduplicates deliveries, and then normalizes the event for Chatbus. App
credentials or a successful OAuth sign-in alone do not supply official chat.

Keep the currently working anonymous Kick realtime integration until that
verified event path demonstrates equivalent behavior. Hosted Vercel account
authorization is not implemented, and an OBS live end-to-end sign-in has not
yet been established.

Official references:
- https://github.com/KickEngineering/KickDevDocs/blob/main/getting-started/generating-tokens-oauth2-flow.md
- https://github.com/KickEngineering/KickDevDocs/blob/main/events/introduction.md
- https://github.com/KickEngineering/KickDevDocs/blob/main/events/webhook-security.md

## Shared transport unification (2026-11-17)

Overlay Kit retains the existing server-side anonymous Kick source and
display-safe mixer. Noita and Sketchy now use the same upstream Chatbus
runtime through their existing local Vite server relay; no public webhook
is required for that path. Local OAuth remains optional, independent and
unchanged. The consumer snapshot pinned at that unification was c3c6558;
the current pin (advanced by the TikTok mixer update) is recorded in
vendor/chatbus/UPSTREAM_COMMIT. Recent chat is now explicitly marked
replay rather than live in the shared social-signal contract.

Verified using a temporary local server on loopback, restore disabled,
isolated configuration, and a public live Kick channel. The real
read-only event stream reported upstream connected and projected 24
messages and 24 social signals: 20 replay, four live. No provider
credentials were used. The normal 527 tests, typecheck and build also
passed. Hosted Vercel artifact is regenerated from the actual source;
no deploy or real OBS rendering claim.

## Official event intake groundwork

Chatbus now provides server-only raw-body signature validation and a pure
normalizer for the ten documented official Kick v1 event families. Overlay
Kit pins that implementation, displays accurate native gift-subscription
counts and presents Kicks gifts using their provider-specific units, gift
name and optional viewer quote. Text templates support {kicks} and {gift}.
The new signed-fixture tests and production-host Chromium fixture smoke
verify the normalization/rendering boundaries. No public receiver,
registration/reconciliation, durable idempotency or official live delivery
has been enabled. Keep anonymous browser/Node chat independent. The public
key endpoint probe from the workstation failed; diagnose before enabling ingress.

## Contract audit corrections

The live public-key endpoint is accessible again: the pinned Chatbus loader
retrieved and validated an RSA key from the real JSON response. Raw PEM
responses are supported too. The normalized events now retain subscription
expiry, reward redemption timestamps/descriptions, reply metadata, source
emote positions, stream category/maturity details and moderation context.
The explicit app-token subscription reconciler lists, creates missing
events, then verifies actual registrations by readback. It is not scheduled
or wired to the relay, and no official subscriptions were created in this
pass. Public ingress, durable deduplication, key cache/rotation and duplicate
transport arbitration still need a host implementation.

## Lifecycle management groundwork

The pinned Chatbus server API now supports explicit inventory-scoped removal
of Kick webhook subscriptions with verified readback, and shared RSA key
caching with coalesced loads, expiry and throttled mismatch-triggered
rotation. No active subscription was removed. Neither helper is wired
to public ingress or the account disconnect UI yet. Persistent delivery
idempotency, host authorization, transport arbitration and live delivery
remain open.

## Durable delivery protection

Chatbus now offers an optional owner-private SQLite claim ledger for
authenticated webhook events. It retains IDs and processing state only,
coordinates separate database connections, and suppresses acknowledged
duplicates across reopen/restart. This is the local persistent-host adapter,
not a serverless shared database. Callbacks remain at-least-once: a crash
between a sink side effect and recording completion can repeat that effect.
No ingress deployment or active receiver configuration was changed.

## Isolated ingress and end-to-end fixture verification

Chatbus now exposes a dedicated loopback-only HTTP webhook listener and
host-populated subscription registry. It combines exact raw-body RSA
verification, the shared signing-key cache and durable delivery claims.
Only POST /webhooks/kick is served. The production Chromium smoke now
sends a signed Kicks fixture through real HTTP, SQLite and the overlay
relay, and verifies the themed alert and quote; a repeated delivery is
acknowledged. This is not a live Kick delivery.

Deployment still requires a separately authorized HTTPS reverse proxy,
trusted inventory hydration/registration, a bounded delivery sink,
transport arbitration and account lifecycle wiring. Do not publish the
control room or configure Kick to reach the local listener directly.

## Coordinated native and official delivery

The opt-in server kickBindings configuration accepts host-verified slug,
official broadcaster user ID and native channel ID mappings. The
kickCoordinator returned from createLiveServer forwards authenticated
official events through the same connected LiveSource as native events.
No browser route can supply bindings or declare official coverage.
Native chat/moderation retains priority while connected; exact chat IDs
deduplicate across fallback. Gift ownership switches independently;
ordinary subscription ownership switches only when both new and renewal
feeds are host-confirmed healthy. Clearing coverage restores fallback.
Official-only families remain available. Unbound channels and other
platforms keep their original transports.

The host must supply verified identities and health updates, clear coverage
on lost delivery, wire the authenticated ingress callback, and decide
when to intentionally discard inactive-source events. Coverage is not
automatically inferred from OAuth or registration. Events without common
IDs may race during ownership transitions; no fuzzy suppression is used.
The Chromium fixture smoke exercises the signed ingress through this
actual opt-in relay path, with overlapping native and official gift notices
and exactly one official gift signal. Public TLS and real Kick delivery
remain pending.

## Verified account identity

After Kick authorization with user:read and channel:read, the local
relay checks the current user's official /users and /channels responses
(without caller-selected IDs), then checks the native channel response
against the official broadcaster user ID. The native channel ID is a
different namespace; the public native request receives no OAuth token.
The live public native response was inspected and confirmed this distinction.
The Accounts panel separates identity verification, event permission,
and webhook delivery. A local same-origin Verify channel action retries
lookup. Sign-out invalidates pending verification, and a stale OAuth
exchange/refresh cannot resurrect a disconnected account.

The verified binding is an in-memory host handoff, not a persistent
authorization or proof of current subscription health. It is cleared on
sign-out and reverified on restart. No subscriptions are provisioned or
removed just by linking an account. The next host lifecycle slice must
consume the binding, manage subscription inventory and coverage, and
connect the dedicated ingress. Tests use fixture account/token responses;
the user's real Kick authorization and live webhook delivery are pending.

## Opt-in subscription host lifecycle

A prepared receiver host may explicitly pass kickWebhookHost to
createLiveServer, supplying its trusted registry, owner-private ownership
file and desired events. This is a server configuration, not a browser
toggle or an implication of account sign-in. It is incompatible with
manual static kickBindings. The verified current account and granted
events scope are required before provisioning. Reconciliation occurs
after verification and periodically (five minutes by default, configurable
from one minute to one hour). Existing native sources can acquire or
release the verified binding without reconnecting. Registration readback
populates the trusted registry, but does not confer delivery-health
coverage or switch ownership of overlapping native events.

Successful creation receipts matching authoritative readback are recorded
in an atomic, app-specific, owner-private JSON file. On sign-out the
registry and dynamic binding are cleared before remote cleanup. Only
recorded IDs for the current verified broadcaster are eligible for deletion;
pre-existing subscriptions remain untouched. Cleanup errors retain
receipts and expose cleanup-pending when the operation is still current.
The file is single-host/single-writer; no token or event payload is stored.
A crash or failed readback between provider creation and receipt persistence
can leave an unowned registration; do not infer ownership retroactively.
If verification is lost before sign-out, retained receipts require a later
verified account and cleanup. Normal server shutdown detaches locally
without deleting remote subscriptions.

The local status API exposes inventory state separately from identity.
The Accounts panel does not yet display the optional host inventory details.
The standalone launcher still does not enable this configuration: the
next slice must compose the prepared ingress, shared registry, durable
delivery ledger and lifecycle manager into an explicitly configured host,
then verify HTTPS reachability and real provider deliveries. No external
registration or deployment was performed by this implementation pass.

## Standalone local receiver

The standalone launcher (pnpm live) now composes the optional Kick
receiver, account lifecycle, trusted registry, app-namespaced SQLite
delivery ledger and existing overlay relay. It remains off by default.
To opt in on a deliberately prepared host, configure all three variables:

- OVERLAY_KICK_WEBHOOK_ENABLED=1
- OVERLAY_KICK_WEBHOOK_PORT=5221 (choose an unused port distinct from the editor)
- OVERLAY_KICK_WEBHOOK_STATE_DIR=/absolute/path/to/existing/private/directory

The directory must be owned by the running user and mode 0700 on Unix.
Use a directory outside the checkout; the receiver requires private app
credentials already configured in ~/.config/chatbus/kick-app.json.
The launcher starts the dedicated loopback listener before attempting
account restoration or reconciliation. It never creates a tunnel, opens
a firewall port or configures the public Kick webhook URL. Enable this
only after intentionally arranging HTTPS ingress for the exact POST
/webhooks/kick route. Never expose the editor or OAuth endpoints.
Default event inventory is all ten supported official v1 types. Native
ownership remains preferred for overlapping families until separate
delivery-health evidence is available. Inactive-channel and deliberately
suppressed events are acknowledged rather than queued for future alerts.

An exclusive receiver.lock prevents two local hosts sharing the same
state directory. Graceful shutdown drains ingress, closes the relay,
closes SQLite, then releases the lock. After an abnormal termination
the operator must verify the previous process is gone before removing
a stale lock; do not remove an active lock. Failed startup releases
resources. No automatic recovery from a crash-stale lock.

Accounts now displays registered/desired counts or inventory errors,
separately from delivery verification. The new integration test uses
the actual standalone composition, local OAuth HTTP callback with
provider fixtures, registered inventory, real signed HTTP requests,
SQLite and relay WebSocket. It observes one signal across two identical
deliveries and checks listener separation, shutdown, exclusive state
ownership, failed-startup recovery and permissions. The existing
Chromium signed webhook overlay smoke also passed. Real public HTTPS,
real account authorization, delivery-health tracking and provider-origin
events are not yet verified.
