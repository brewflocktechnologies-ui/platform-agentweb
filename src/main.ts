import { PlatformUI } from '@brewflocktechnologies-ui/ui-kit'
import UApp from '@nuxt/ui/components/App.vue'
import ui from '@nuxt/ui/vue-plugin'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { createApp, h } from 'vue'
import App from './App.vue'
import { createAppRouter } from './router'
import './styles/main.css'

// UApp provides tooltips, toasts and overlays. This bootstrap file is the one place an app may import it.
createApp({ render: () => h(UApp, null, { default: () => h(App) }) })
  .use(createPinia())
  .use(createAppRouter())
  .use(VueQueryPlugin, {
    queryClientConfig: { defaultOptions: { queries: { staleTime: 30_000 } } },
  })
  .use(ui)
  .use(PlatformUI, { messages: { 'error.back': 'Back to the workspace' } })
  .mount('#app')
