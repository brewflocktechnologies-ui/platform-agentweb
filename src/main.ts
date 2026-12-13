import UApp from '@nuxt/ui/components/App.vue'
import ui from '@nuxt/ui/vue-plugin'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { createApp, h } from 'vue'
import App from './App.vue'
import { createAppRouter } from './router'
import './styles/main.css'

// UApp provides tooltips, toasts and overlays. This bootstrap file is the one place an app may import it.
// The kit's PlatformUI plugin is left out on purpose: in this version it imports every component, which
// roughly doubles the bundle. Without it the kit uses its default wording.
createApp({ render: () => h(UApp, null, { default: () => h(App) }) })
  .use(createPinia())
  .use(createAppRouter())
  .use(VueQueryPlugin, {
    queryClientConfig: { defaultOptions: { queries: { staleTime: 30_000 } } },
  })
  .use(ui)
  .mount('#app')
