import { buildProfile } from './scripts/buildProfile.mjs';
import { cpSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import exclusions from './scripts/production-asset-exclusions.json';

// Retain originals for Blender, icon validation and development. Only skip
// audited paths, so new assets in the same folders still ship by default.
function productionAssets(): Plugin {
  const excluded = new Set(exclusions);
  let publicDir: string;
  let mode: string;
  let profile: string;
  return {
    name: 'production-assets',
    apply: 'build',
    configResolved(config) {
      publicDir = config.publicDir;
      mode = config.mode;
      profile = JSON.stringify(buildProfile(mode, config.env));
      if (!['development', 'testing', 'production'].includes(mode)) throw new Error('Unknown game build mode.');
      if (mode !== 'development' && config.env.VITE_GAME_API && !config.env.VITE_GAME_API.startsWith('https://')) {
        throw new Error('Use an HTTPS account endpoint for testing and production.');
      }
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'android-profile.json', source: profile });
      this.emitFile({ type: 'asset', fileName: 'game-mode.txt', source: mode });
    },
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
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/backend/**'] },
    watch: { ignored: ['**/test-results/**', '**/playwright-report/**', '**/artifacts/**', '**/backend/**'] },
    allowedHosts: ["statute-morse-stowing.ngrok-free.dev"]
  },
  build: {
    copyPublicDir: false,
    target: 'esnext',
    rollupOptions: { input: { game: 'index.html', characters: 'custom-characters.html' } }
  }
});

