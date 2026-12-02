import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths, so the build works on a GitHub Pages project URL
  // (https://<user>.github.io/<repo>/) without knowing the repo name.
  base: './',
  server: { port: 5173, strictPort: true },
  build: { target: 'es2022', sourcemap: true },
});
