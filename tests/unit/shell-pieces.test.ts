import { config, flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, type FunctionalComponent } from 'vue'
import { createMemoryHistory, createRouter, type RouteRecordRaw } from 'vue-router'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { MyTenant, Notification, Page, Tenant, TenantMember, TenantRole } from '@/api'
import App from '@/App.vue'
import NotificationsMenu from '@/features/notifications/NotificationsMenu.vue'
import AppTopbar from '@/features/shell/AppTopbar.vue'
import TenantSwitcher from '@/features/shell/TenantSwitcher.vue'
import TenantCard from '@/features/team/TenantCard.vue'
import ChatSupervisePage from '@/pages/ChatSupervisePage.vue'
import TeamPage from '@/pages/TeamPage.vue'
import { useSessionStore } from '@/stores/session'
import { useTenantStore } from '@/stores/tenant'
import { mountPanel } from './dialog-helper'
import { fakeShell } from './shell-helper'

const setupPlugins = config.global.plugins
const isRouter = (p: unknown) => !!p && typeof p === 'object' && 'push' in p && 'resolve' in p

afterEach(() => {
  config.global.plugins = setupPlugins
  setActiveTenant(null)
  vi.restoreAllMocks()
})

/** Puts a router with these routes in place of the shared one, on `path`. */
async function routerOn(path: string, routes: RouteRecordRaw[]) {
  const router = createRouter({ history: createMemoryHistory(), routes })
  config.global.plugins = [router, ...setupPlugins.filter((p) => !isRouter(p))]
  await router.push(path)
  return router
}
const page = { template: '<div class="page" />' }
const titled = (path: string, title: string): RouteRecordRaw => ({
  path,
  component: page,
  meta: { view: 'workspace', title },
})
const mine = (id: string, name: string, role: TenantRole = 'OWNER'): MyTenant => ({
  tenantId: id,
  tenantKey: id,
  name,
  status: 'ACTIVE',
  role,
})
const tenant = (over: Partial<Tenant> = {}): Tenant => ({
  id: 't-acme',
  tenantKey: 'acme',
  name: 'Acme',
  status: 'ACTIVE',
  createdAt: 1_000,
  updatedAt: 2_000,
  ...over,
})
const named = (wrapper: Awaited<ReturnType<typeof mountPanel>>, label: string) =>
  wrapper.findAll('button').find((b) => b.text() === label)

describe('App', () => {
  it('announces a change of page by its title', async () => {
    const router = await routerOn('/a', [titled('/a', 'Inbox'), titled('/b', 'Team')])
    await mountPanel(App)
    await router.push('/b')
    await vi.waitFor(() => expect(document.title).toContain('Team'))
    expect(document.title).toContain('Brewflock')
  })

  it('says nothing for a page without a title', async () => {
    const router = await routerOn('/a', [
      titled('/a', 'Inbox'),
      { path: '/c', component: page, meta: { view: 'workspace' } },
    ])
    await mountPanel(App)
    await router.push('/c')
    await flushPromises()
    expect(document.title).not.toContain('undefined')
  })

  it('shows the page the route names', async () => {
    await routerOn('/a', [titled('/a', 'Inbox')])
    const wrapper = await mountPanel(App)
    expect(wrapper.find('.page').exists()).toBe(true)
  })
})

describe('AppTopbar', () => {
  it('shows the path to the page, and what a screen puts at its start', async () => {
    await routerOn('/team', [titled('/team', 'Team')])
    vi.spyOn(api, 'listMyTenants').mockResolvedValue([mine('t-acme', 'Acme')])
    const WithStart: FunctionalComponent = () =>
      h(AppTopbar, null, { start: () => h('i', { class: 'drawer-button' }) })
    const wrapper = await mountPanel(WithStart)
    const bar = wrapper.findComponent({ name: 'PTopBar' })
    expect(bar.props('crumbs')).toEqual([{ label: 'Workspace' }, { label: 'Team' }])
    expect(wrapper.find('.drawer-button').exists()).toBe(true)
  })

  it('switches the person between online and offline', async () => {
    await routerOn('/team', [titled('/team', 'Team')])
    vi.spyOn(api, 'listMyTenants').mockResolvedValue([])
    const wrapper = await mountPanel(AppTopbar)
    const presence = wrapper.findComponent({ name: 'PPresenceToggle' })
    const session = useSessionStore()
    session.online = true
    await flushPromises()
    expect(presence.props('status')).toBe('online')
    presence.vm.$emit('toggle')
    await flushPromises()
    expect(session.online).toBe(false)
    expect(presence.props('status')).toBe('offline')
  })

  it('has a title-less crumb on a page without one', async () => {
    await routerOn('/x', [{ path: '/x', component: page }])
    vi.spyOn(api, 'listMyTenants').mockResolvedValue([])
    const wrapper = await mountPanel(AppTopbar)
    expect(wrapper.findComponent({ name: 'PTopBar' }).props('crumbs')).toEqual([
      { label: 'Workspace' },
      { label: '' },
    ])
  })
})

describe('TenantSwitcher', () => {
  it('lists the tenants and switches to the one chosen', async () => {
    vi.spyOn(api, 'listMyTenants').mockResolvedValue([mine('t-acme', 'Acme'), mine('t-b', 'Bolt')])
    const wrapper = await mountPanel(TenantSwitcher)
    const select = wrapper.findComponent({ name: 'PSelect' })
    await vi.waitFor(() => expect(wrapper.find('[aria-label="Tenant: Acme"]').exists()).toBe(true))
    select.vm.$emit('update:modelValue', 't-b')
    await flushPromises()
    expect(useTenantStore().activeId).toBe('t-b')
    select.vm.$emit('update:modelValue', undefined)
    await flushPromises()
    expect(useTenantStore().activeId).toBeNull()
  })

  it('shows nothing for a person in no tenant', async () => {
    vi.spyOn(api, 'listMyTenants').mockResolvedValue([])
    const wrapper = await mountPanel(TenantSwitcher)
    expect(wrapper.findComponent({ name: 'PSelect' }).exists()).toBe(false)
  })
})

describe('NotificationsMenu', () => {
  const note = (id: string, over: Partial<Notification> = {}): Notification => ({
    id,
    title: `Note ${id}`,
    source: 'Billing',
    at: Date.now() - 3 * 60_000,
    unread: true,
    ...over,
  })
  const centre = (wrapper: Awaited<ReturnType<typeof mountPanel>>) =>
    wrapper.findComponent({ name: 'PNotificationCenter' })

  it('hands the notifications over with their age and source', async () => {
    vi.spyOn(api, 'listNotifications').mockResolvedValue([
      note('n-1'),
      note('n-2', { unread: false }),
    ])
    const wrapper = await mountPanel(NotificationsMenu)
    expect(centre(wrapper).props('state')).toBe('ready')
    const items = centre(wrapper).props('items') as Array<{
      id: string
      detail: string
      unread: boolean
    }>
    expect(items.map((i) => i.id)).toEqual(['n-1', 'n-2'])
    expect(items[0]!.detail).toMatch(/ago · Billing$/)
    expect(items[1]!.unread).toBe(false)
  })

  it('marks everything read, or clears everything, when asked', async () => {
    vi.spyOn(api, 'listNotifications').mockResolvedValue([note('n-1')])
    const markAll = vi.spyOn(api, 'markAllNotificationsRead').mockResolvedValue(undefined as never)
    const clear = vi.spyOn(api, 'clearNotifications').mockResolvedValue(undefined as never)
    const wrapper = await mountPanel(NotificationsMenu)
    centre(wrapper).vm.$emit('mark-all-read')
    await flushPromises()
    expect(markAll).toHaveBeenCalledTimes(1)
    centre(wrapper).vm.$emit('clear-all')
    await flushPromises()
    expect(clear).toHaveBeenCalledTimes(1)
  })

  it('reports an error and asks again when told to retry', async () => {
    const list = vi.spyOn(api, 'listNotifications').mockRejectedValue(new ApiError(500, 'down'))
    const wrapper = await mountPanel(NotificationsMenu)
    await vi.waitFor(() => expect(centre(wrapper).props('state')).toBe('error'))
    list.mockResolvedValue([note('n-1')])
    centre(wrapper).vm.$emit('retry')
    await vi.waitFor(() => expect(centre(wrapper).props('state')).toBe('ready'))
  })
})

describe('TenantCard', () => {
  async function mountCard(role: TenantRole, result: Tenant | ApiError = tenant()) {
    vi.spyOn(api, 'listMyTenants').mockResolvedValue([mine('t-acme', 'Acme', role)])
    const get = vi
      .spyOn(api, 'getMyTenant')
      .mockImplementation(() =>
        result instanceof ApiError ? Promise.reject(result) : Promise.resolve(result),
      )
    const wrapper = await mountPanel(TenantCard)
    await flushPromises()
    return { wrapper, get }
  }

  it('shows the tenant with its key and status, and lets an owner rename it', async () => {
    const { wrapper } = await mountCard('OWNER')
    expect(wrapper.text()).toContain('Acme')
    expect(wrapper.text()).toContain('Key acme')
    expect(wrapper.text()).toContain('Active')
    await named(wrapper, 'Rename')!.trigger('click')
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })

  it('does not offer to rename to an admin', async () => {
    const { wrapper } = await mountCard('ADMIN')
    expect(named(wrapper, 'Rename')).toBeUndefined()
  })

  it('warns when the tenant is not active, and cannot be renamed then', async () => {
    const { wrapper } = await mountCard('OWNER', tenant({ status: 'SUSPENDED' }))
    expect(wrapper.text()).toContain('This tenant is suspended')
    expect(named(wrapper, 'Rename')!.attributes('disabled')).toBeDefined()
  })

  it('offers to try again when the tenant cannot be loaded', async () => {
    const { wrapper, get } = await mountCard('OWNER', new ApiError(500, 'down'))
    expect(wrapper.text()).toContain('The tenant could not be loaded.')
    get.mockResolvedValue(tenant())
    await named(wrapper, 'Try again')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Key acme'))
  })
})

describe('TeamPage', () => {
  const member = (id: string): TenantMember => ({
    id,
    userId: `u-${id}`,
    displayName: `Person ${id}`,
    email: `${id}@x.test`,
    role: 'MEMBER',
    status: 'ACTIVE',
    createdAt: 1_000,
  })
  async function mountTeam(role: TenantRole) {
    vi.spyOn(api, 'listMyTenants').mockResolvedValue([mine('t-acme', 'Acme', role)])
    vi.spyOn(api, 'getMyTenant').mockResolvedValue(tenant())
    const members: Page<TenantMember> = { items: [member('m-1')], page: 0, size: 20, total: 1 }
    vi.spyOn(api, 'listTeam').mockResolvedValue(members)
    const wrapper = await mountPanel(TeamPage)
    await flushPromises()
    return wrapper
  }

  it('shows the tenant and its team to someone who manages members, who can add one', async () => {
    const wrapper = await mountTeam('ADMIN')
    expect(wrapper.text()).toContain('Your team')
    expect(wrapper.text()).toContain('Key acme')
    expect(wrapper.text()).toContain('Person m-1')
    await named(wrapper, 'Add member')!.trigger('click')
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })

  it('shows a member nothing of it', async () => {
    const wrapper = await mountTeam('MEMBER')
    expect(wrapper.text()).toContain('You do not have access to this')
    expect(wrapper.text()).not.toContain('Person m-1')
    expect(named(wrapper, 'Add member')).toBeUndefined()
  })
})

describe('ChatSupervisePage', () => {
  async function mountSupervise(permissions: string[]) {
    fakeShell({ permissions })
    vi.spyOn(api, 'listWorkspaceConversations').mockResolvedValue({ items: [], nextBeforeId: null })
    vi.spyOn(api, 'listSupervisedInboxes').mockResolvedValue([])
    vi.spyOn(api, 'listSupervisedAgents').mockResolvedValue([])
    vi.spyOn(api, 'listUnitMembers').mockResolvedValue({ items: [], page: 0, size: 100, total: 0 })
    vi.spyOn(api, 'listTeam').mockResolvedValue({ items: [], page: 0, size: 20, total: 0 })
    const wrapper = await mountPanel(ChatSupervisePage)
    await flushPromises()
    return wrapper
  }
  /** Reka's tabs switch on mouse down, not on click. */
  async function openTab(wrapper: Awaited<ReturnType<typeof mountSupervise>>, name: string) {
    const tab = wrapper.findAll('[role="tab"]').find((t) => t.text() === name)
    if (!tab) throw new Error(`No tab "${name}"`)
    await tab.trigger('mousedown', { button: 0, ctrlKey: false })
    await flushPromises()
  }

  it('shows a supervisor the conversations first, and the agents on the second tab', async () => {
    const wrapper = await mountSupervise(['chat.supervise'])
    expect(wrapper.text()).toContain('Supervise chat')
    await vi.waitFor(() => expect(wrapper.text()).toContain('No open conversations'))
    await openTab(wrapper, 'Agents')
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain('No agents are enrolled in this workspace'),
    )
  })

  it('shows someone who may not supervise that they have no access', async () => {
    const wrapper = await mountSupervise(['chat.agent'])
    expect(wrapper.text()).toContain('You do not have access to this')
    expect(wrapper.findAll('[role="tab"]')).toHaveLength(0)
  })
})
