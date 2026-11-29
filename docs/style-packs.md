# Overlay Kit chat style packs

Style packs are a **presentation layer**, not separate chat overlays. The
Chatbus adapter, admission/expiry scene, moderation, layouts, emotes, and
animation lifecycle remain owned by Overlay Kit.

## Chat appearance

The Studio chat editor uses Classic with the existing palette, background,
typography, badges, and paint controls. Paper and Phosphor are no longer
selectable chat styles or chat-trigger effects. Old chat style values fall
back to Classic; other settings are unaffected. The local style registry
remains available for the independent Events material renderer and trusted
custom hosts.

Styles are scoped to a scene root via `data-chat-style`. Applying a local
style never reparses messages, reconstructs active rows, restarts Chatbus
or owns expiry timers.

## Trusted extension contract

`src/style-packs.ts` exports `ChatStylePack`, `registerChatStylePack`,
`applyChatStylePack`, `getChatStylePack` and `listChatStylePacks`.

An application with **trusted local code** can register an idempotent,
uniquely named style and attach any extra lifecycle-bound decoration:

```ts
import { registerChatStylePack } from '@myrqyry/overlay-kit';

const unregister = registerChatStylePack({
  id: 'custom-ink',
  name: 'Custom Ink',
  description: 'Hand-painted accents',
  mount(root) {
    root.classList.add('custom-ink');
    return () => root.classList.remove('custom-ink');
  },
});
```

The host must import any authored CSS explicitly and apply the registered
style id through `createChatFeed({stylePack: 'custom-ink'})` or
`feed.configure({stylePack:'custom-ink'})`. Cleanup is called exactly once
when switching away or disposing the feed. Style IDs are validated and
unknown IDs fall back to `plain`.

**Boundary:** registration is deliberately **not** a remote-plugin loader,
a sandbox, or a marketplace. Mount hooks have ordinary DOM access and must
only be loaded from code the host trusts. The editor/OBS chat URL uses Classic; custom hosts may explicitly apply
trusted local packages. Do not run
arbitrary user-supplied JavaScript, CSS, URL schemes or HTML from a gallery.

## Editing built-in packs

1. Define the stable id, name and description in `src/style-packs.ts`.
2. Add scoped rules to `src/chat-style-packs.css`. Avoid global selectors,
   animation loops, or restructuring `.overlay-chat-message`.
3. Expose new styles only through explicitly supported host controls.
4. Preserve `--chat-bg-alpha`, `[data-message-background]`, and 0% behavior. Pack-authored fills should target only `data-message-background="theme"`; do not clobber user-color/name-paint fills, base emote width, moderation, user-selected fonts or motion transforms.
5. Add contract/URL tests, then verify in Chromium in Stack, Strip and
   Spotlight modes and at a narrow OBS canvas width. Actual OBS CEF is
   a separate validation boundary.

For custom hosts, import `@myrqyry/overlay-kit/chat-style-packs.css`.
The bundled Studio and browser sources import the stylesheet automatically.
