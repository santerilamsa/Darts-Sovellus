/** @file Configures React, Tailwind, import aliases and development hot reloading. Code provenance requires author verification. */

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const rootPath = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** Kirjoittaa buildiin sw.js:n, jossa on lista välimuistiin tallennettavista tiedostoista ja niistä laskettu versio. */
function serviceWorker(): Plugin {
  return {
    name: 'darts-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const publicDir = rootPath('./public');
      const publicFiles = (readdirSync(publicDir, { recursive: true }) as string[])
        .filter((name) => statSync(join(publicDir, name)).isFile())
        .map((name) => name.replaceAll('\\', '/'));
      const template = readFileSync(rootPath('./pwa/sw.js'), 'utf-8');
      const hash = createHash('sha256').update(template);
      for (const name of Object.keys(bundle).sort()) {
        const item = bundle[name];
        hash.update(name).update(item.type === 'chunk' ? item.code : item.source);
      }
      for (const name of [...publicFiles].sort()) hash.update(name).update(readFileSync(join(publicDir, name)));
      const files = [...new Set([...Object.keys(bundle), ...publicFiles])].map((name) => `/${name}`).sort();
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template
          .replace("'darts-pro-__VERSION__'", `'darts-pro-${hash.digest('hex').slice(0, 12)}'`)
          .replace('= __PRECACHE__;', `= ${JSON.stringify(files)};`),
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), serviceWorker()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./', import.meta.url)),
      },
    },
    build: {
      // Firebase-kirjasto on yksinään n. 580 kB; muut tiedostot jäävät selvästi tämän alle.
      chunkSizeWarningLimit: 600,
      rolldownOptions: {
        output: {
          // Kirjastot omiin tiedostoihinsa: ne pysyvät selaimen välimuistissa, kun vain sovellus päivittyy.
          codeSplitting: {
            groups: [
              { name: 'firebase', test: /node_modules[\\/](@firebase|firebase)[\\/]/ },
              { name: 'vendor', test: /node_modules[\\/]/ },
            ],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
