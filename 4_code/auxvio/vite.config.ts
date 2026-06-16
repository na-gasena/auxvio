import { defineConfig } from 'vitest/config'

// Vite（dev/build）と Vitest（test）の共通設定。
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
