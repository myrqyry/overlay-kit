# Overlay Kit Mod Board Relay (Cloudflare Durable Objects)

Tiny standalone WebSocket room relay so Overlay Kit and `@myrqyry/chatbus` stay 100% static on GitHub Pages while remote moderators get ~30 Hz dragging and persistent code rotation.

## Deploy (Free Tier)

```bash
cd workers/mod-board-relay
npx wrangler deploy
```

Set `ALLOWED_ORIGINS` in `wrangler.toml` (for example `https://myrqyry.github.io`) before deploying to restrict room creation to your GitHub Pages origin.

## Connect from Overlay Kit

1. Open `mod-board-editor.html` on GitHub Pages.
2. Switch **Sync mode** to **Remote relay (Cloudflare Worker / WS)**.
3. Paste your deployed Worker URL into **Relay URL** (or set `VITE_MOD_BOARD_RELAY_URL` in your Pages build environment to pre-fill it).
4. Click **Start Board**, copy the **OBS Source URL** into OBS Studio, and share the **Mod Invite Link** or room ID and share code with moderators.

## Architecture Notes

- Reuses `src/mod-board-room.ts` and `src/mod-board-contract.ts` directly — no duplicated validation or reducer logic.
- Uses Durable Object WebSocket Hibernation with `ping` -> `{"type":"heartbeat","version":1}` auto-response so idle streams do not consume compute duration.
- Persists room state and rotated `epoch` in Durable Object storage so code revocations survive restarts and OBS reloads.
