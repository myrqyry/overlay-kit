# Moderator Overlay Board

The Moderator Overlay Board lets a streamer share a rotatable room code with moderators so they can place and freely drag text callouts or images onto a transparent OBS Browser Source (`mod-board.html`).

## Security and Role Separation

Every board room uses three separate credentials—never share the OBS source link or host secret with moderators:

- **OBS Browser Source (`mod-board.html`)**: Uses a read-only `viewToken` inside the URL fragment (`#board=...`). Fragments are never sent in HTTP requests, and if the URL is leaked on stream it cannot modify the board.
- **Moderator Editor (`mod-board-editor.html`)**: Uses a short, unambiguous 8-character **Share Code** (`XXXX-XXXX`, excluding `0/O/1/I`). Moderators can add, move, resize, and remove unlocked items while the board is not frozen.
- **Streamer Host (`mod-board-editor.html`)**: Holds the `hostSecret` in browser storage to **Rotate** the share code (immediately disconnecting active moderators while keeping OBS connected), **Freeze** the board, **Lock** individual items, toggle external image URLs, or **Panic Clear** the canvas.

### Streamer IP Protection

By default (`allowExternalImages = false`), the board accepts image URLs only from `@myrqyry/chatbus`'s approved emote CDNs (`parseApprovedEmoteSource`: Twitch, 7TV, BTTV, FFZ, Kick). Moderators can browse and drop channel emotes directly in the browser without exposing the streamer's home IP address to arbitrary third-party image hosts. Streamers can explicitly opt into arbitrary `https:` image URLs per room, and turning the option back off immediately strips non-approved external images from the board.

## Deployment Modes (GitHub Pages Compatible)

Overlay Kit and `@myrqyry/chatbus` remain 100% static on GitHub Pages (`dist-pages`):

1. **Same-browser preview (zero backend)**: Uses `BroadcastChannel` for instant multi-tab testing on the same browser profile (`#board=local.<roomId>.<viewToken>`).
2. **Remote moderators (Cloudflare Durable Object relay)**: Deploy the standalone worker in `workers/mod-board-relay/` (`npx wrangler deploy`) and enter its `https://` URL in `mod-board-editor.html` (or set the `MOD_BOARD_RELAY_URL` GitHub Actions variable for `VITE_MOD_BOARD_RELAY_URL`).

## Start and Share a Board

1. Open the shield button in the editor, or visit the same deployment's `mod-board-editor.html`.
2. In **Streamer Host**, choose the transport and landscape/portrait format, optionally set a channel for emote selection, then click **Start Board**.
3. Use **Open OBS View** to check the transparent renderer or **Copy OBS Source URL** to configure an OBS Browser Source. Set its dimensions to match the scene. For OBS or moderators in a separate browser profile, configure the remote relay first.
4. Use **Copy Mod Invite Link** or share the room ID and share code; moderators open **Moderator Join**, paste the invite (or enter room details and relay URL), then click **Join Board**. A share code alone is not a complete manual room address.
5. Use **Rotate**, **Freeze board**, per-item locking or **Panic Clear Board** to manage the active session. Keep arbitrary external HTTPS image URLs disabled unless you explicitly trust those destinations.

The hosted static app does not automatically provision a relay. Follow the [worker setup](../workers/mod-board-relay/README.md) to deploy one, configure allowed origins and choose the remote transport.

## Coordinates and OBS Sizing

All positions and widths are normalized to `0..100` percentages and text sizing uses CSS Container Queries (`cqmin`) inside `container-type: size`, so items dragged in a moderator's browser window land at the exact same relative coordinates and visual scale in 720p, 1080p, or 1440p OBS Browser Sources. Optional `?broadcastSafe=action|title&bottomClearance=0..30` query parameters apply standard Overlay Kit broadcast-safe margins.
