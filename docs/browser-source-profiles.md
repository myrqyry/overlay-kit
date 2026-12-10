# Static browser source profiles

The Pages editor reuses the existing source-profile inspector and
canonical settings schema. Publishing stores one bounded, normalized
record per view/name in same-origin localStorage. Independent sources
listen to storage changes; there is no polling, websocket, server API or
credential transfer. A same-document change event handles local consumers.
The original local relay profile transport is unchanged.

Profile URLs include profileMode=browser, a validated profile name, the
canonical appearance snapshot and the current selected channels. Sources
without matching browser storage render the snapshot; matching storage
takes precedence. A missing or malformed record does not overwrite the
last valid appearance. Only appearance changes sync; channels remain
explicit in the URL. Stop syncing leaves the last record intact. An
editor reload does not attach automatically. The original ordinary URL
and portable HTML remain snapshots.

Storage is same-origin and browser-profile scoped, not shared across
desktop Chromium and an independent OBS CEF profile. No cross-device
sync is implied. The editor must be in the receiving profile for live
edits; otherwise copy a fresh snapshot. Native OBS profile-sync UI has
not been separately qualified. Browser storage is bounded to 64 named
records, with the existing 32768-character normalized query limit;
storage failures stop syncing with an error. Saved profiles can be listed, explicitly loaded and resumed, or deleted with confirmation. The editor compares the last known canonical query before each write or delete and stops on conflict. This is optimistic stale-version detection, not an atomic compare-and-swap or concurrent-editor ownership lock.

## Verification (2026-11-28)

Four focused regressions cover scoped hydration and change, canonical
snapshot URLs, missing/deleted records, isolation, cleanup and bounds.
Production static Pages Chromium smoke
(tests/manual/browser-source-profiles-smoke.mjs) used real Twitch chat:
two independent documents in one profile updated mounted rows from
28px to 34px, without replacing their content or changing their URLs.
An ordinary snapshot and an isolated browser profile stayed at 28px.
Stop syncing prevented later 40px edits from propagating; a new document
opened after the editor closed restored 34px. No relay API calls or
uncaught page errors. The existing local server browser smoke passed
unchanged, including inherited theme changes, mounted row identity,
stop sync and reopening. Both production builds and full test suite
passed. No dependencies added, no deployment.


## Saved profile recovery checkpoint

The editor can reopen a named record without publishing stale draft settings.
Existing names require explicit Load & sync; deletion is scoped to the chosen
view/name and confirms the action. Sequential stale edits and stale deletion
are rejected. Five profile tests passed. The actual static Pages browser test
used live Twitch chat and two editor windows to verify recovery, 34px to 36px
update, rejection of a stale 42px edit, deletion retaining mounted appearance,
and new-document fallback to 28px. The existing local relay browser test,
typecheck, Pages/normal/portable builds and all 795 tests (152 files) passed.
Same-profile-only scope is unchanged; no atomic locking or native OBS profile
UI qualification. No deployment.

## Editor lifecycle module

`src/editor-profile-session.ts` owns explicit attachment, per-view state,
serialized/coalesced commits, recovery, stopping and conflict handling.
The editor supplies canonical appearance queries and renders state; the
browser storage and local relay adapters own persistence and link generation.
A stopped profile discards queued commits but cannot undo a relay save
already in flight. Browser expected-query checks remain optimistic, not
atomic across tabs. The source subscription and renderer are unchanged.

Four lifecycle regressions exercise both adapters, recovery and stale edits,
coalescing and stopping with an in-flight relay write, response validation,
and scoped deletion. All 799 tests across 153 files passed; typecheck,
Pages/normal/portable builds and both existing live browser profile smokes
passed. No new dependency, native process or deployment.

## Optional local OBS program-scene profiles

The local relay can select an existing named profile according to the active OBS program scene. This is an explicitly enabled host configuration and requires `obsScene=1` on each local stable source URL; ordinary local and browser-only profiles remain unchanged. See [local OBS scene-aware profiles](obs-scenes.md) for mapping, pause behavior and setup.
