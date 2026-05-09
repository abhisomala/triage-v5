import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  build: {
    // Output goes to /webroot at project root — Devvit serves this directory
    outDir: '../webroot',
    emptyOutDir: true,
  },
});
