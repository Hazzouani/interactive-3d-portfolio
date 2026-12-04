import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths, so the build works on any static host and path:
  // Vercel (DEC-064) now, a custom domain later, without knowing the URL.
  base: './',
  server: { port: 5173, strictPort: true },
  build: { target: 'es2022', sourcemap: true },
});
