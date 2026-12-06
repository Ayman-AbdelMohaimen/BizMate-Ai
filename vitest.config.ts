import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    exclude: ['tests/e2e/**', 'node_modules/**', 'dist/**'],
    env: {
      NODE_ENV: 'test',
    },
    testTimeout: 20000,
    hookTimeout: 20000,
  },
});
