# Local OBS scene-aware profiles

Overlay Kit's optional local relay integration observes the active OBS program scene using the [OBS WebSocket v5 protocol](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md). It is disabled by default and does not change OBS scenes, sources, outputs or streaming settings.

## Setup

1. In OBS, enable the WebSocket server under Tools → WebSocket Server Settings. Retain authentication. Overlay Kit connects only to IPv4 loopback (`127.0.0.1`); the default OBS port is 4455.
2. Publish the desired named source profiles using the local Studio. Use a fallback profile such as `base` and a separate named profile per desired scene/view. Profile names are lowercase URL-safe identifiers (1–48 characters).
3. In the local relay launch shell, opt in and supply exact program scene names and mappings. Use a private input prompt for the password rather than putting it in command history. Example Bash session:

```bash
export OVERLAY_OBS_ENABLED=1
export OVERLAY_OBS_PORT=4455
export OVERLAY_OBS_SCENES='{"Game":{"chat":"game","events":"game"},"BRB":{"events":"brb","pauseAlerts":true},"Just Chatting":{"chat":"chatting"}}'
read -rs -p 'OBS WebSocket password: ' OVERLAY_OBS_PASSWORD
echo
export OVERLAY_OBS_PASSWORD
pnpm live
```

The same environment is supported by `pnpm dev`. Omit the password variable only if the explicitly configured OBS server does not require authentication. Do not share the launch environment, log credentials, place them in source URLs, or commit them. No password is persisted by this adapter.

4. Copy the existing local stable source URL and append `&obsScene=1`. For example, `http://127.0.0.1:5219/events.html?profile=base&obsScene=1`. Repeat for each independently opted-in view. Ordinary named source URLs without this parameter are unaffected. Use the actual port printed by the relay. GitHub Pages, hosted relays, portable HTML and Studio preview frames do not activate this integration.

## Mapping and behavior

The host accepts at most 64 exact, case-sensitive scene names with optional `chat`, `wall`, `avatars`, `events` profile names and boolean `pauseAlerts`. A missing per-view mapping uses the original named profile. An absent mapped profile also falls back to the original named profile if available; without either saved record, the source uses its initial URL appearance. When the mapped profile is published or edited it applies in-place through the same profile store. Scene names may contain spaces; profile names remain validated independently. Invalid configuration is rejected at launch without logging the mapping or password.

The Events source initially holds alert playback until its first local profile decision or stream error. On a known paused scene, it uses the existing playback pause path; waiting alerts remain in the existing bounded queue, an already displayed alert retains the existing pause semantics, and persistent widgets continue receiving provider state. Queue pressure may evict waiting alerts according to existing priority rules. Only an adapter-owned pause is released; it does not intentionally resume a pause it did not acquire. Scene changes apply the new profile before releasing the pause. No OBS item visibility is changed. Program scene changes are used, not studio-mode preview changes.

Disconnect, unknown scene, collection switch, authentication failure or disabled integration returns to the named fallback and releases the adapter-owned pause (fail-open; not an alert suppression guarantee during outages). If the local SSE transport itself disconnects, the initial source URL appearance is restored until the server snapshot is available again. Authentication failures, unsupported RPC and explicit OBS session kicks stop retries until the relay is restarted. Other disconnects retry with 1–30 second bounded backoff. The observer uses one socket, one deadline/retry timer, native ping/pong and a bounded 64 KiB incoming frame limit; it does not accept arbitrary RPC requests.

The relay serves only a derived profile snapshot and pause decision through a loopback Host/origin-checked read-only SSE route, capped at 64 subscribers with bounded output buffering. No raw scene name, OBS password, challenge, arbitrary request proxy or private configuration is sent to the browser. Existing profile publish rules remain unchanged. No additional package or persistent state file is needed.

## Qualification

All 1,088 tests across 210 files passed at four workers, plus TypeScript, normal/hosted, Pages and portable builds. Five new tests cover opt-in mapping validation, pause ownership, actual localhost WebSocket authentication, stale initial scene snapshot rejection, derived HTTP profile streaming, live profile updates, missing-profile fallback, foreign-origin refusal, disconnect and authentication-failure retry suppression. The real Chromium smoke uses the built source and actual local relay HTTP/SSE/WebSocket paths with a controlled OBS v5 peer and normalized Chatbus raid fixture. The source starts at BRB font 44px without displaying the raid, applies a live edit to 48px, moves to Game at 30px and presents the queued raid, then restores fallback 21px on disconnect. An ordinary source remains at its original profile.

Native OBS CEF and connection to the actual running authenticated OBS instance remain unqualified. No OBS password was read and no OBS settings were changed. Enable the feature deliberately with your own credentials and scene mappings.

## Local manual controls

When the optional [local action protocol](local-actions.md) is enabled, the manual playback hold and the OBS scene hold are independent. Resume releases only the manual hold; changing scenes releases only the scene hold. Runtime mute persists across appearance profile changes, and clearing alerts restores any outstanding holds.
