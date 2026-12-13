import { fileURLToPath, URL } from 'node:url'
import ui from '@nuxt/ui/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [vue(), ui({ scanPackages: ['@brewflocktechnologies-ui/ui-kit'] })],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    // One copy of Nuxt UI and Vue, even when the kit resolves them from its own node_modules.
    dedupe: ['vue', 'vue-router', '@nuxt/ui'],
  },
})
