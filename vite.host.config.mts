/**
 * Studio's engine for a Hermes host (src/host/main.ts): one file for Node 20+, with nothing to install, which the
 * Conduit plugin carries and starts (hermes-conduit-notifier's studio_engine.py). `pnpm build:host` writes
 * out/host/studio-engine.mjs.
 */
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import { version } from './package.json'

const STRINGS = resolve(__dirname, 'src/shared/strings.json')

export default defineConfig({
  // the engine speaks English (what the phone shows comes from its own words): the other languages stay out of the file
  plugins: [{ name: 'english-only', enforce: 'pre', load: id => (resolve(id) === STRINGS ? '{}' : null) }],
  define: { __ENGINE_VERSION__: JSON.stringify(version) },
  ssr: { noExternal: true, target: 'node' },
  build: {
    ssr: resolve(__dirname, 'src/host/main.ts'),
    outDir: resolve(__dirname, 'out/host'),
    emptyOutDir: true,
    target: 'node20',
    minify: false,
    rollupOptions: { output: { format: 'es', entryFileNames: 'studio-engine.mjs', codeSplitting: false } }
  }
})
