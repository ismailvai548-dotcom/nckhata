import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

function pwaPrecachePlugin() {
  return {
    name: 'nckhata-sw-precache',
    closeBundle() {
      const distDir = path.resolve(process.cwd(), 'dist');
      const swPath = path.join(distDir, 'sw.js');
      const assetsDir = path.join(distDir, 'assets');
      if (!fs.existsSync(swPath) || !fs.existsSync(assetsDir)) return;

      const assetFiles = fs.readdirSync(assetsDir)
        .filter((f) => /\.(js|css|wasm|woff2|svg|png)$/i.test(f) && !/-(cyrillic|greek|vietnamese)-/i.test(f))
        .map((f) => `/assets/${f}`);
      const precache = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', ...assetFiles];
      const versionTag = `nc-khata-v1.1.1-${Date.now().toString(36)}`;

      let swCode = fs.readFileSync(swPath, 'utf8');
      swCode = swCode.replace(/const CACHE_NAME = [^;]+;/, `const CACHE_NAME = '${versionTag}';`);
      swCode = swCode.replace(/const PRECACHE_ASSETS = \[[^\]]*\];/, `const PRECACHE_ASSETS = ${JSON.stringify(precache)};`);
      fs.writeFileSync(swPath, swCode, 'utf8');
    }
  };
}

export default defineConfig({
  plugins: [pwaPrecachePlugin()],
  optimizeDeps: {
    exclude: ['@mtcute/wasm']
  },
  build: {
    target: 'es2022',
    minify: 'esbuild',
    cssMinify: true
  }
});
