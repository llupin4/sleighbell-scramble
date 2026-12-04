/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// base './' so the built bundle works from any subdirectory (static hosting).
export default defineConfig({
  base: './',
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});