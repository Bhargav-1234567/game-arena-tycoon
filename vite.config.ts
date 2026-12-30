import { cpSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import exclusions from './scripts/production-asset-exclusions.json';

// Retain originals for Blender, icon validation and development. Only skip
// audited paths, so new assets in the same folders still ship by default.
function productionAssets(): Plugin {
  const excluded = new Set(exclusions);
  let publicDir: string;
  return {
    name: 'production-assets',
    apply: 'build',
    configResolved(config) { publicDir = config.publicDir; },
    writeBundle(options) {
      if (!publicDir || !options.dir) return;
      cpSync(publicDir, options.dir, {
        recursive: true,
        force: false,
        filter: file => !excluded.has(relative(publicDir, file).split(sep).join('/'))
      });
    }
  };
}

export default defineConfig({
  publicDir: 'public',
  plugins: [productionAssets()],
  server: {
    port: 3000,
    open: false,
    watch: { ignored: ['**/test-results/**', '**/playwright-report/**', '**/artifacts/**'] },
    allowedHosts: ["statute-morse-stowing.ngrok-free.dev"]
  },
  build: {
    copyPublicDir: false,
    target: 'esnext',
    rollupOptions: { input: { game: 'index.html', characters: 'custom-characters.html' } }
  }
});

