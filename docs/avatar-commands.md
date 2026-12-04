# Viewer avatar commands

Enable **Viewer avatar commands** under Avatars → Behavior. Default off preserves ordinary message-driven movement. Commands are local presentation actions only; they never send chat, grant privileges, or invoke provider operations.

| Command | Behavior |
| --- | --- |
| `!jump` | One bounded hop |
| `!wave` | Animated hand for 1.5 simulated seconds |
| `!sleep` | Rest and closed eyes for 3.5 simulated seconds |
| `!dance` | Alternating steps, bob and hand movement for 2.5 simulated seconds |
| `!greet @user` | Approach the existing uniquely matched other viewer in the same platform/channel/source, then wave if close enough, for up to 2.5 simulated seconds |
| `!species robot` | Select one of bunny, cat, frog, ghost, slime or robot, only in Mixed mode |

Exact short case-insensitive textual commands and normalized textual mentions are accepted after ordinary avatar user admission. Extra text, artwork and unknown or ambiguous greeting targets do not execute. The existing replay exclusion applies to Avatars. Commands arriving through the existing admitted message transport or the owning Studio simulation are presentation input, not authenticated administrative operations. Chat's separate Hide bot commands option can suppress visible chat rows without suppressing avatar actions.

A shared five-second monotonic cooldown per viewer applies across all six commands. Cooldown memory is bounded to 512 identities, including recently evicted actors; old entries can be evicted under churn. Active actions are bounded by the existing simulation clock and protected from routine chat activity and group celebration. A hidden document pauses simulation, but the cooldown clock continues. There is no command queue, extra timer, RAF, network request or persistence. A rejected command does not spawn a creature or change its movement; normal unrecognized messages retain the ordinary behavior.

The greeting moves only the sender, toward the target's position when the action starts. The target is not controlled, tracked continuously, or guaranteed to be reached before the action ends. Fixed species override a viewer choice; returning to Mixed restores the choice while that actor remains active. Choices disappear on actor eviction, moderation removal, clear, disable, or deletion of the active selection message. Deleting the active action message cancels it; an airborne creature completes its physical landing. Disabling commands cancels actions and resets personal species choices. Existing bounded message deduplication is retained.

## Qualification

Seven new deterministic tests cover parsing, mode and cooldown bounds, ordinary message interference, scoped greeting, moderation, replay permission, species choices, eviction/empty scene recovery and independent URLs. Thirty-six focused tests and all 987 tests in 189 files passed, along with TypeScript and local/hosted/Pages/portable builds. Real Chromium with a controlled WebSocket fixture verified actual canvas sleep, replay and ignored-user exclusion, 30-command burst suppression, independent chat command hiding, moderation cancellation, robot selection/cooldown, empty-scene recovery and Studio URL round trip. The browser clock was advanced explicitly for cooldown recovery. Other actions are covered by world-level tests, not individually qualified in native OBS CEF or on live providers.
