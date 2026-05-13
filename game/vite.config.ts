import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],

  // 🔴 THIS FIXES DEVVIT BROWSER LOADING
  base: './',

  build: {
    outDir: '../dist/client',
    emptyOutDir: true,
  },
});