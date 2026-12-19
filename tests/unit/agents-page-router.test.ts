import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { ApiError, api } from '@/api'
import type { Agent, Kpi } from '@/api'
import AgentsPage from '@/pages/AgentsPage.vue'
import { createAppRouter } from '@/router'
import { useSessionStore } from '@/stores/session'
import { mountPanel } from './dialog-helper'

const notify = vi.hoisted(() => vi.fn())
vi.mock('@brewflocktechnologies-ui/ui-kit', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  usePlatformToast: () => ({ notify }),
}))

// Loading the router brings in every page, which is slow under coverage.
vi.setConfig({ testTimeout: 30_000 })

afterEach(() => vi.restoreAllMocks())

const agent = (id: string, name: string): Agent => ({
  id,
  name,
  description: `${name} answers questions`,
  status: 'active',
  footnote: 'Handled 12 chats',
})
const kpi = (id: string, label: string): Kpi => ({ id, label, value: '42', note: 'this week' })

describe('AgentsPage', () => {
  async function mountAgents(agents: Agent[] | ApiError, kpis: Kpi[] | ApiError = []) {
    const settle = <T>(v: T | ApiError) =>
      v instanceof ApiError ? Promise.reject(v) : Promise.resolve(v)
    const list = vi.spyOn(api, 'listAgents').mockImplementation(() => settle(agents))
    vi.spyOn(api, 'listKpis').mockImplementation(() => settle(kpis))
    const wrapper = await mountPanel(AgentsPage)
    await flushPromises()
    return { wrapper, list }
  }
  const named = (wrapper: Awaited<ReturnType<typeof mountAgents>>['wrapper'], label: string) =>
    wrapper.findAll('button').find((b) => b.text().startsWith(label))

  it('shows the figures and the agents', async () => {
    const { wrapper } = await mountAgents(
      [agent('a-1', 'Helper'), agent('a-2', 'Scout')],
      [kpi('k-1', 'Resolved'), kpi('k-2', 'Handoffs')],
    )
    const text = wrapper.text()
    expect(text).toContain('AI Agents')
    expect(text).toContain('Resolved')
    expect(text).toContain('Handoffs')
    expect(text).toContain('Helper')
    expect(text).toContain('Scout')
    expect(text).toContain('Handled 12 chats')
  })

  it('says settings are not part of this version when Configure is used', async () => {
    const { wrapper } = await mountAgents([agent('a-1', 'Helper')])
    await named(wrapper, 'Configure')!.trigger('click')
    expect(notify).toHaveBeenCalledWith({
      title: 'Coming soon',
      description: 'Settings for Helper are not part of this version.',
    })
  })

  it('opens the dialog to create an agent', async () => {
    const { wrapper } = await mountAgents([agent('a-1', 'Helper')])
    await named(wrapper, '+ Create Agent')!.trigger('click')
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })

  it('shows a loading state before the data arrives', async () => {
    vi.spyOn(api, 'listAgents').mockReturnValue(new Promise(() => undefined))
    vi.spyOn(api, 'listKpis').mockReturnValue(new Promise(() => undefined))
    const wrapper = await mountPanel(AgentsPage)
    expect(wrapper.text()).toContain('Loading agents')
  })

  it('offers to try again when either list cannot be loaded', async () => {
    const { wrapper, list } = await mountAgents(new ApiError(500, 'down'))
    expect(wrapper.text()).toContain('Your agents could not be loaded.')
    list.mockResolvedValue([agent('a-1', 'Helper')])
    await named(wrapper, 'Try again')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Helper'))
  })
})

describe('router (mock sign-in, no BFF)', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    setActivePinia(createPinia())
  })

  it('sends a signed-out visitor to log in, without a next path', async () => {
    const router = createAppRouter(createMemoryHistory())
    await router.push('/team')
    expect(router.currentRoute.value.fullPath).toBe('/login')
  })

  it('lets a signed-in person in, and turns /login and the root into the agents page', async () => {
    const router = createAppRouter(createMemoryHistory())
    await useSessionStore().signIn()
    await router.push('/team')
    expect(router.currentRoute.value.path).toBe('/team')
    await router.push('/login')
    expect(router.currentRoute.value.path).toBe('/agents')
    await router.push('/')
    expect(router.currentRoute.value.path).toBe('/agents')
  })

  it('keeps Tenants for platform administrators', async () => {
    const router = createAppRouter(createMemoryHistory())
    const session = useSessionStore()
    await session.signIn()
    expect(session.platformAdmin).toBe(true)
    await router.push('/tenants')
    expect(router.currentRoute.value.path).toBe('/tenants')
    session.platformAdmin = false
    await router.push('/tenants/t-1')
    expect(router.currentRoute.value.path).toBe('/agents')
  })

  it('names every page it serves, and shows a missing page as not found', async () => {
    const router = createAppRouter(createMemoryHistory())
    await useSessionStore().signIn()
    const titles = new Map<string, string>()
    for (const path of [
      '/agents',
      '/people',
      '/team',
      '/organizations',
      '/organizations/o-1',
      '/workspaces/w-1',
      '/chat/setup',
      '/chat/supervise',
      '/plan',
      '/inbox',
      '/inbox/c-1',
    ]) {
      await router.push(path)
      titles.set(path, String(router.currentRoute.value.meta.title))
    }
    expect([...titles.values()].every((t) => t && t !== 'undefined')).toBe(true)
    await router.push('/no/such/page')
    expect(router.currentRoute.value.meta.title).toBe('Page not found')
    expect(router.currentRoute.value.meta.view).toBe('error')
  })

  it('can load every page component on demand', async () => {
    const router = createAppRouter(createMemoryHistory())
    const loaders = router
      .getRoutes()
      .map((r) => r.components?.default)
      .filter((c): c is () => Promise<unknown> => typeof c === 'function')
    const loaded = await Promise.all(loaders.map((load) => load()))
    expect(loaded.length).toBeGreaterThan(10)
    expect(loaded.every(Boolean)).toBe(true)
  })
})
