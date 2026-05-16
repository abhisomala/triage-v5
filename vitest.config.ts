import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
  },
  resolve: {
    // Allow .js imports to resolve to .ts files (ESM convention used throughout src/)
    extensions: ['.ts', '.js'],
  },
});
