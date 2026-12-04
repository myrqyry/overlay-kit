# Mini avatar speech bubbles

Avatars → Behavior → Mini speech bubbles is independent of Emote thought artwork and defaults off. Admitted non-emote textual messages and mentions can create one short speech bubble per creature. Bot commands, media-bearing messages, replay and artwork-filtered messages cannot become speech. Ordinary emote thoughts retain their established artwork/text fallback and duration.

Text is plain canvas content, with whitespace collapsed, at most 64 graphemes (512 UTF-16 units) and a maximum of three measured lines. The shared grapheme segmenter is used when available; older environments fall back to code points. Layout prefers word boundaries, breaks long runs at grapheme boundaries and ellipsizes overflow. The bubble reserves additional vertical headroom, stays upright and expires after four simulation seconds. Only the latest thought is retained. The source can show fewer than 64 graphemes due to measured line capacity.

Speech measurements are cached per active creature and discarded on replacement, expiry, moderation, font changes, clear or disposal. No new timer, animation loop, network request or persisted transcript. Disabling speech removes active speech without clearing emote thoughts. Hidden documents still pause the simulation.

Moderation finds currently visible thought IDs directly among the bounded actors, even after the recent-message admission cache has evicted an ID. Deletion also refreshes its bounded deduplication tombstone and repaints immediately (or clears hidden pixels). User and source clears repaint immediately as well. Deletion does not retain an unbounded permanent ban list; tombstones can eventually be evicted under churn.

## Qualification

Six regressions initially failed due to the missing module, then passed, covering grapheme truncation, word wrapping, command/media exclusion, expiry, deletion after 513 intervening IDs, immediate repaint, measurement cache, containment and URL isolation. Thirty-eight focused tests and all 1,002 tests in 192 files passed, along with TypeScript and local/hosted/Pages/portable builds. Real Chromium controlled WebSocket source test verified a three-line ellipsized bubble, actual canvas pixels, measured text containment at 240×160, Japanese wrapping, moderation/duplicate suppression, replay and command exclusion, preserved emote thought, default-off behavior and Studio live toggle/URL. Native OBS CEF and live providers remain untested.
