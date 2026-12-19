import { config } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import AuthPage from '@/pages/AuthPage.vue'
import { mountPanel } from './dialog-helper'

const setupPlugins = config.global.plugins
const isRouter = (p: unknown) => !!p && typeof p === 'object' && 'push' in p && 'resolve' in p

afterEach(() => {
  config.global.plugins = setupPlugins
  vi.restoreAllMocks()
})

/** The page on the route a person is on: `login` and `signup` differ by their route's `mode`. */
async function mountOn(path: '/login' | '/signup') {
  const component = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', component, meta: { mode: 'login' } },
      { path: '/signup', component, meta: { mode: 'signup' } },
    ],
  })
  config.global.plugins = [router, ...setupPlugins.filter((p) => !isRouter(p))]
  await router.push(path)
  return { wrapper: await mountPanel(AuthPage), router }
}

describe('AuthPage', () => {
  it('tells the sign-in story beside the sign-in card', async () => {
    const { wrapper } = await mountOn('/login')
    const text = wrapper.text()
    expect(text).toContain('Meet your AI')
    expect(text).toContain('1.2s Avg Reply')
    expect(text).toContain('Welcome Back')
    expect(wrapper.find('img.mascot').attributes('alt')).toBe('Brewflock AI mascot')
  })

  it('tells the sign-up story beside the sign-up card', async () => {
    const { wrapper } = await mountOn('/signup')
    const text = wrapper.text()
    expect(text).toContain('Build your AI')
    expect(text).toContain('3 AI Agents')
    expect(text).toContain('Join Brewflock')
  })

  it('changes its words when the route changes between the two', async () => {
    const { wrapper, router } = await mountOn('/login')
    await router.push('/signup')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Build your AI'))
    expect(wrapper.text()).not.toContain('Meet your AI')
    await router.push('/login')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Meet your AI'))
  })

  it('stops its timer when it is left mid-change', async () => {
    const { wrapper, router } = await mountOn('/login')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      await router.push('/signup')
      const pending = vi.getTimerCount()
      expect(pending).toBeGreaterThan(0)
      wrapper.unmount()
      expect(vi.getTimerCount()).toBeLessThan(pending)
    } finally {
      vi.useRealTimers()
    }
  })
})
