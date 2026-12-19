import { config, enableAutoUnmount } from '@vue/test-utils'
import ui from '@nuxt/ui/vue-plugin'
import { afterEach } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/:any(.*)*', component: { template: '<div />' } }],
})
config.global.plugins = [router, ui]

enableAutoUnmount(afterEach)

// jsdom has no layout, so a few browser methods that Nuxt UI and Reka UI call do not exist.
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => undefined
if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => undefined
