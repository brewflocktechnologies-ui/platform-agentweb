import { fileURLToPath, URL } from 'node:url'
import ui from '@nuxt/ui/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue(), ui({ scanPackages: ['@brewflocktechnologies-ui/ui-kit'] })],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    dedupe: ['vue', 'vue-router', '@nuxt/ui'],
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts'],
    setupFiles: ['tests/unit/setup.ts'],
    // Unit tests run on the mock whatever a developer's local `.env` says; a test that needs the BFF stubs it itself.
    env: { VITE_BFF_BASE: '' },
    // Mounting a dialog in jsdom takes seconds when many test files run at once (coverage makes it slower).
    testTimeout: 20_000,
    // `vitest run --coverage` writes coverage/lcov.info for SonarQube (sonar-project.local.properties).
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      exclude: ['**/*.d.ts'],
      reporter: ['lcov', 'text-summary'],
    },
    server: { deps: { inline: [/@nuxt\/ui/, /@brewflocktechnologies-ui/] } },
  },
})
