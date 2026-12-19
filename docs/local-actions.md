# Local control dock and action protocol

Optional, disabled by default. Controls are scoped to an explicit overlay view and target name, independent of named appearance profiles and OBS program-scene mappings.

## Enable locally

Start the relay with:

```bash
OVERLAY_LOCAL_ACTIONS=1 pnpm live
```

The same flag works with `pnpm dev`. Append `control=main` to a local browser source URL (using & when a query already exists). Example:

- Events source: `http://127.0.0.1:5219/events.html?profile=base&obsScene=1&control=main`
- Custom Browser Dock: `http://127.0.0.1:5219/local-controls.html?view=events&target=main`

Use the actual relay port. The `obsScene=1` part is optional and requires separately configured [OBS scene profiles](obs-scenes.md). Each source must explicitly opt in; multiple sources with the same view and target all receive the action. Target names are lowercase URL-safe identifiers, 1–48 characters. No action setting is stored in appearance profiles.

In OBS, open Docks → Custom Browser Docks and add the dock URL. The dock lets you select a view and target, sends only explicit button clicks, and confirms Clear before sending. No actual OBS dock installation is performed automatically.

## Button integrations

For a local Stream Deck HTTP request action, send POST to `http://127.0.0.1:5219/api/actions` with these headers and JSON body. A local shell example:

```bash
curl --fail-with-body -sS http://127.0.0.1:5219/api/actions \
  -H 'Content-Type: application/json' \
  -H 'X-Overlay-Action: 1' \
  --data '{"view":"events","target":"main","action":"skip"}'
```

| Action | Supported views | Behavior |
| --- | --- | --- |
| pause / resume | Events | Set or release the manual playback hold. Cannot override an OBS scene hold. |
| skip / replay | Events | Skip current or replay last original alert, only while no manual or scene hold is active. |
| mute / unmute | Events, Chat, Wall | Mute current and subsequent local chimes and Events speech, or restore configured audio. Does not change saved volume. |
| clear | All | Clear local presentation, active cues and chat/avatar content; for Events, clear alert queue/history, preserving playback holds. Persistent provider widgets are intentionally retained. |
| test-command / test-event | Chat, Wall | Supply an additional key field with an existing configured selector, such as "!hype", "raid" or "chorus:5". Local synthetic cue only; does not publish to live chat, provider APIs or choreography followers. |

Example trigger request: `{"view":"wall","target":"main","action":"test-command","key":"!hype"}`. The source uses the existing configured rule, permission fixture, threshold and cooldown; missing rules produce no cue. Tests are silent. No arbitrary script, raw provider event, arbitrary audio URL or OBS RPC is accepted.

With local actions enabled, `GET /api/targets` returns the currently connected targets as a read-only snapshot (`{"targets":[...]}`). Each entry reports `view`, `target`, `connections`, `connectedAt` (earliest active stream timestamp), mirrored `paused` and `muted` booleans, `lastAction`, and `lastActionAt`. The flags mirror `pause`/`resume`/`mute`/`unmute` actions sent through this protocol since a stream connected; they do not read source settings, OBS scene holds or actual playback state and are not execution acknowledgement. A target disappears when its last action stream closes. The route requires the same loopback Host/Origin guards, accepts only GET, and returns 404 when local actions are disabled.

The response `{"delivered":1}` means the server wrote the command to one matching connected stream, not that the browser executed it. No subscribers returns 409; disabled integration 404; invalid request 400; disallowed host/origin/headers 403; rate limit 429. Commands are not persisted, queued for offline clients or replayed on reconnect. Runtime mute and manual holds last for that document, not across reloads. Repeated explicit button clicks are independent commands.

## Boundaries

The server binds IPv4 loopback. The action routes validate the loopback Host and reject foreign browser origins; JSON POST requires the custom header. Native local HTTP clients without Origin are deliberately supported. This is a trusted-local-process boundary, not per-user authentication or a network API. Do not expose the endpoint via a tunnel, network proxy or public server. Hosted/static Pages, portable sources and Studio previews do not activate local actions. The static dock disables its controls outside HTTP loopback.

The command fanout is bounded to 64 subscriptions, 16 KiB pending output per stream, 20 requests per second per relay and a 2 KiB request body. Each command carries a timestamp; sources reject packets more than two seconds old or in the future. No action history, retry queue or new animation loop is created. A source may miss an action while disconnected or heavily throttled. Do not use this protocol for safety-critical output control.

## Verification

All 1,092 tests across 211 files passed at four workers, with TypeScript, normal/hosted, Pages and portable builds. Regression coverage: strict action schema and view/target validation, disabled route, foreign-origin/header rejection, disconnected target refusal, scoped actual HTTP/SSE delivery, independent pause holds and runtime mute across profile edits. Built Chromium with a controlled OBS v5 peer and actual local relay verified dock clicks, both independent hold directions, queued raid resume, replay and skip, mute/unmute delivery, configured Wall trigger and clearing it, ordinary source isolation and disconnect fallback. Mute behavior is also verified at the audio/speech controller level. The first browser run timed out waiting for a one-second background alert; explicit foreground synchronization, source pause/pending diagnostics and a longer test dwell established the actual playback path. A subsequent fixture selector typo was corrected. Native Stream Deck hardware, OBS Custom Browser Dock/CEF and physical audio remain untested.
