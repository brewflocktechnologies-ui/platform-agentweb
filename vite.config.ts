import { fileURLToPath, URL } from 'node:url'
import ui from '@nuxt/ui/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  // The local gateway serves the dev server as agentweb.platform.localhost (INFRA traefik/routes)
  server: {
    allowedHosts: ['agentweb.platform.localhost'],
    // The BFF is on the app's own origin everywhere; in dev the proxy makes it so.
    proxy: {
      '/bff': {
        target: process.env.BFF_DEV_TARGET ?? 'http://localhost:8082',
        changeOrigin: false,
      },
    },
  },
  plugins: [vue(), ui({ scanPackages: ['@brewflocktechnologies-ui/ui-kit'] })],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    // One copy of Nuxt UI and Vue, even when the kit resolves them from its own node_modules.
    dedupe: ['vue', 'vue-router', '@nuxt/ui'],
  },
})
