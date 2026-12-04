import { readdirSync, statSync } from 'node:fs';
import { defineConfig } from 'vite';
import { htmlMeta } from './scripts/html-meta.js';
import { vercelAnalytics } from './scripts/analytics.js';

// Sizes of the models, for the loading bar when the host sends no
// Content-Length (Vercel compresses them with Brotli; src/model/loader.js).
const modelsDir = new URL('./public/models/', import.meta.url);
const modelSizes = Object.fromEntries(readdirSync(modelsDir).filter((f) => f.endsWith('.glb')).map((f) => [f, statSync(new URL(f, modelsDir)).size]));

export default defineConfig({
  define: { __MODEL_SIZES__: JSON.stringify(modelSizes) },
  // Relative asset paths, so the build works on any static host and path:
  // Vercel (DEC-064) now, a custom domain later, without knowing the URL.
  base: './',
  // Title, description and link-preview tags come from the content (T12.2).
  // Visitor statistics, live site only (DEC-072).
  plugins: [htmlMeta(), vercelAnalytics()],
  server: { port: 5173, strictPort: true },
  build: {
    target: 'es2022',
    // No source maps in the production build (T11.3): visitors never load them,
    // and the code is public on GitHub anyway.
    sourcemap: false,
    // three.js alone is about 670 KB (167 KB gzipped); don't warn about that file.
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        // three.js in a file of its own: it rarely changes, so browsers keep it
        // cached when a new version of the site goes live (T11.3).
        codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] },
      },
    },
  },
});
