import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';

const shared = resolve(__dirname, 'src/shared');

/** The ad blocker looks for its page script in node_modules, which is not shipped: ours instead. */
const adblockPage = {
  name: 'adblock-page',
  enforce: 'pre' as const,
  resolveId: (id: string, importer?: string) => (id === './preload_path.js' && /adblocker-electron[\\/]dist/.test(importer ?? '') ? resolve(__dirname, 'src/main/adblock-page-path.ts') : null),
};

// The packages are bundled too, not shipped as they are (electron-builder.config.cjs): a few files
// to read at start instead of a thousand, and only what is used of them.
export default defineConfig({
  main: {
    plugins: [adblockPage],
    resolve: { alias: { '@shared': shared } },
    build: { externalizeDeps: false },
  },
  preload: {
    resolve: { alias: { '@shared': shared } },
    // index = app bridge; yt-guest = the YouTube player page's pipe (see main/yt-player.ts)
    build: { externalizeDeps: false, rollupOptions: { input: { index: resolve(__dirname, 'src/preload/index.ts'), 'yt-guest': resolve(__dirname, 'src/preload/yt-guest.ts') } } },
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    resolve: {
      alias: {
        '@shared': shared,
        '@': resolve(__dirname, 'src/renderer/src'),
        // compressed 3D models (1 MB of decoders): the only model shown is our logo, an SVG
        'three/addons/loaders/DRACOLoader.js': resolve(__dirname, 'src/renderer/src/lib/no-draco.ts'),
      },
    },
    plugins: [
      react(),
      // Dev server only: React Fast Refresh needs an inline preamble and its socket; production keeps the strict CSP.
      { name: 'dev-csp', apply: 'serve', transformIndexHtml: (html: string) => html.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'").replace("connect-src 'self'", "connect-src 'self' ws://localhost:*") },
    ],
    build: { rollupOptions: { input: resolve(__dirname, 'src/renderer/index.html') } },
  },
});
