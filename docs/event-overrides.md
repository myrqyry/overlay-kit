# Events type, tier and threshold overrides

The Events tab has one base visual configuration and an optional ordered list of
overrides. A subscription alert, for example, uses the base settings until a
rule for `subscription` tier `2` or `3` matches. An override replaces only the
fields it declares; a tier rule inherits the matching event-wide rule before
falling back to the base.

## Where

**Events → Presentation → Type and tier overrides** is a compact repeater:

- **Event** — subscription, gift subscription, raid, follow, cheer, donation,
  or reward redemption.
- **Tier (optional)** — a provider tier label. Leave empty to target the whole
  event type.
- **Minimum (optional)** — bits for cheers, viewers for raids, gifted subscriptions for gift alerts, or Kicks for Kick gift donations. Blank matches any amount; zero requires explicit numeric evidence.
- **Appearance / Accent / Typeface / Entrance / Entrance duration / Exit /
  Exit duration / Alert dwell (ms) / Text size / Chime** — each field has an **Inherit** state.

Add one rule per desired target. Rules are stored in `eventOverrides` as JSON in
Events presets, current editor settings and OBS source URLs. The parser is
bounded to 12 rules and silently drops malformed entries so one bad link cannot
break the whole Events configuration.

## Editorial Print

Choose **Editorial Print** (`editorial-print`) in the base alert appearance or matching rule. Subscriptions use a membership ticket, raids use the Chat Gazette and gift subscriptions use postal stationery. Other alert kinds fall back to Soft. The alert still uses its configured wording, quote, audio and timing; a gift letter can name the destination channel when supplied. Persistent widgets use their own appearance and do not offer Editorial Print.

## Matching

1. A rule must match the alert's event kind.
2. Start with the base settings, then apply the last matching type-only rule.
3. Apply the highest qualifying type-wide minimum threshold, when explicit matching units are available.
4. Apply the last matching exact-tier rule, then the highest qualifying threshold for that tier.
5. At each layer, later whole rules win ties. Unmatched alerts use the base settings. Missing numeric evidence does not match a minimum rule, even if it is zero.

For example, a subscription rule can set a Bell chime and Pop entrance while
a tier-3 rule changes only the accent. Tier 3 retains both the Bell and Pop.
Existing JSON, presets and OBS URLs require no migration; configurations that
previously relied on the tier rule discarding event-wide settings can explicitly
set those fields to their desired values.

The active alert applies its resolved values to the existing alert surface; this
does not create a second renderer or transport. Overrides affect presentation
only: event admission, trigger toggles, queue order, text, and Chatbus data are
unchanged. The separate minimum-admission settings still determine whether a signal enters the queue.

Dwell is the active display duration before exit animation (250–30,000 ms). It is resolved when an alert becomes active or is replayed, and drives the progress bar, pause/resume and queue deadline. Editing the effective dwell restarts that dwell, but unrelated settings or base changes masked by an override do not. Changes during exit do not restart the exiting card. Queued alerts resolve against current settings when displayed.

Kicks use only explicit Kick gift evidence. Currency amounts, TikTok gift counts and other donation measurements are not interpreted as Kicks. Fiat donation thresholds are intentionally not implemented without a currency-specific comparison contract. The Test this override button creates a synthetic event with the minimum matching measurement, respecting the global admission threshold; competing higher-priority rules can still win.

## Tier evidence

Chatbus supplies `SocialSignalV1.event.tier` only when the source reports a
known tier:

- Twitch `1000` / `2000` / `3000` become `1` / `2` / `3`; `Prime` stays `Prime`.
- YouTube keeps its supplied member-level name.
- Providers or events without known tier evidence have no tier, so only a
  type-wide rule (including a type-wide numeric threshold) can match them.

Tier labels are provider-scoped. They are not cross-platform identity rankings,
and Overlay Kit never infers them from usernames, badge artwork or prices.
Matching is case-insensitive and normalizes the Twitch numeric labels.

## Verification boundary

Unit tests cover bounded parsing, option/preset/URL round-tripping, precedence,
tier normalization, and application to the real alert surface. The full suite
passed 570 tests across 102 files, with TypeScript and the production build.
Built-Chromium checks verified the editor repeater and a synthetic tier-3
subscription using the violet/paper/fold-collapse/dissolve override on the real
Events page, with zero page errors. This is not a native OBS CEF or
live-provider tier test.

Current qualification: 890 tests across 170 files, typecheck and both production builds passed. The Chromium threshold fixture uses the real editor component and Events preview page, verifies URL serialization, matched and below-threshold dwell, pause, replay and ordinary-source isolation. The full Studio queue-policy smoke also verifies a 500-bit override test button, 3000 ms dwell, exact tiers, admission, priority and capacity. Native OBS CEF and live provider data were not exercised.
