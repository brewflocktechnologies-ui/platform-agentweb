import { PlatformUI } from '@brewflocktechnologies-ui/ui-kit'
import UApp from '@nuxt/ui/components/App.vue'
import ui from '@nuxt/ui/vue-plugin'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { createApp, h } from 'vue'
import { RouterView } from 'vue-router'
import { router } from './router'
import './styles/main.css'

// UApp provides tooltips, toasts and overlays. This bootstrap file is the one place an app may import it.
createApp({ render: () => h(UApp, null, { default: () => h(RouterView) }) })
  .use(createPinia())
  .use(router)
  .use(VueQueryPlugin)
  .use(ui)
  .use(PlatformUI)
  .mount('#app')
