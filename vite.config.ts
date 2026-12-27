import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const here = (name: string) => fileURLToPath(new URL(name, import.meta.url));
export default defineConfig({
  base: process.env.VITE_OVERLAY_BROWSER_ONLY==='1' ? './' : '/',
  esbuild: { legalComments: 'inline' },
  build: {
    outDir: 'dist-demo',
    rollupOptions: {
      output: {
        // Rollup can remove upstream comments before esbuild sees the chunk.
        // Reproduce the original headers only in chunks containing GSAP.
        banner: chunk => Object.keys(chunk.modules).some(id => id.includes('/node_modules/gsap/'))
          ? ['gsap-core.js', 'CSSPlugin.js'].map(file => {
              const header = readFileSync(here('node_modules/gsap/'+file),'utf8').match(/\/\*![\s\S]*?\*\//)?.[0];
              if (!header) throw new Error('GSAP copyright header missing: '+file);
              return header;
            }).join('\n')
          : '',
      },
      input: { ...(process.env.VITE_OVERLAY_BROWSER_ONLY==='1'?{}:{nowPlaying:here('now-playing.html'),eventInspector:here('event-inspector.html')}), twitchSetup:here('twitch-setup.html'), youtubeSetup:here('youtube-setup.html'),editor: here('index.html'), stage: here('stage.html'), flatStage: here('flat-stage.html'), character: here('character.html'), modBoard: here('mod-board.html'), modBoardEditor: here('mod-board-editor.html'), wall: here('wall.html'), chat: here('chat.html'), avatars: here('avatars.html'), events: here('events.html') },
    },
  },
  test: { environment: 'jsdom' },
});
