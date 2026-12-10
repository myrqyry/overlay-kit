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

## Official event delivery

Kick's official `chat.message.sent`, follow, subscription and gift events
arrive at a publicly reachable HTTPS **webhook** configured in the Kick
developer portal, not over the OAuth callback. Do not enable webhooks without a receiving endpoint that verifies Kick's
public-key signature on the exact raw body, authenticates the event identity,
deduplicates deliveries, and then normalizes the event for Chatbus. App
credentials or a successful OAuth sign-in alone do not supply official chat.

Anonymous Kick realtime remains the ordinary chat source; the optional receiver is separate. Hosted Vercel account
authorization is not implemented, and an OBS live end-to-end sign-in has not
yet been established.

Official references:
- https://github.com/KickEngineering/KickDevDocs/blob/main/getting-started/generating-tokens-oauth2-flow.md
- https://github.com/KickEngineering/KickDevDocs/blob/main/events/introduction.md
- https://github.com/KickEngineering/KickDevDocs/blob/main/events/webhook-security.md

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
separately from delivery verification. Real public HTTPS, account authorization and provider-origin event delivery remain unverified.
