import { config, flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { AuditEntry, Page, Tenant, TenantMember } from '@/api'
import TenantDetailPage from '@/pages/TenantDetailPage.vue'
import { mountPanel, pageText } from './dialog-helper'

const setupPlugins = config.global.plugins
const isRouter = (p: unknown) => !!p && typeof p === 'object' && 'push' in p && 'resolve' in p
/** The shared test router has no `:id` parameter, which this page reads from the address. */
function swapRouter(router: Router) {
  config.global.plugins = [router, ...setupPlugins.filter((p) => !isRouter(p))]
}

afterEach(() => {
  config.global.plugins = setupPlugins
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const tenant = (over: Partial<Tenant> = {}): Tenant => ({
  id: 't-9',
  tenantKey: 'nine',
  name: 'Nine Ltd',
  status: 'ACTIVE',
  createdAt: 1_000,
  updatedAt: 2_000,
  ...over,
})
const member = (id: string, over: Partial<TenantMember> = {}): TenantMember => ({
  id,
  userId: `u-${id}`,
  displayName: `Person ${id}`,
  email: `${id}@x.test`,
  role: 'ADMIN',
  status: 'ACTIVE',
  createdAt: 1_000,
  ...over,
})
const entry = (id: string, over: Partial<AuditEntry> = {}): AuditEntry => ({
  id,
  actorUserId: 'abcdef123456',
  action: 'tenant.suspended',
  resourceType: 'tenant',
  resourceId: 't-9',
  createdAt: 1_000,
  ...over,
})
const page = <T>(items: T[], total = items.length, pageNo = 0): Page<T> => ({
  items,
  page: pageNo,
  size: 20,
  total,
})

interface Fakes {
  tenant?: Tenant | ApiError
  members?: Page<TenantMember> | ApiError
  audit?: Page<AuditEntry> | ApiError
}
async function mountDetail(fakes: Fakes = {}) {
  const settle = <T>(value: T | ApiError) =>
    value instanceof ApiError ? Promise.reject(value) : Promise.resolve(value)
  const spies = {
    tenant: vi.spyOn(api, 'getTenant').mockImplementation(() => settle(fakes.tenant ?? tenant())),
    members: vi
      .spyOn(api, 'listTenantMembers')
      .mockImplementation(() => settle(fakes.members ?? page([member('m-1')]))),
    audit: vi
      .spyOn(api, 'listTenantAudit')
      .mockImplementation(() => settle(fakes.audit ?? page([entry('a-1')]))),
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/tenants/:id', component: { template: '<div />' } }],
  })
  swapRouter(router)
  await router.push('/tenants/t-9')
  const wrapper = await mountPanel(TenantDetailPage)
  await flushPromises()
  return { wrapper, router, ...spies }
}

/** Reka's tabs switch on mouse down, not on click. */
async function openTab(wrapper: Awaited<ReturnType<typeof mountDetail>>['wrapper'], name: string) {
  const tab = wrapper.findAll('[role="tab"]').find((t) => t.text() === name)
  if (!tab) throw new Error(`No tab "${name}"`)
  await tab.trigger('mousedown', { button: 0, ctrlKey: false })
  await flushPromises()
}
const named = (wrapper: Awaited<ReturnType<typeof mountDetail>>['wrapper'], label: string) =>
  wrapper.findAll('button').find((b) => b.text() === label)

describe('TenantDetailPage', () => {
  it('shows the tenant with its status, key and the members tab first', async () => {
    const { wrapper, tenant: spy, members } = await mountDetail()
    const text = wrapper.text()
    expect(text).toContain('Nine Ltd')
    expect(text).toContain('Key nine')
    expect(text).toContain('Active')
    expect(text).toContain('Person m-1')
    expect(text).toContain('m-1@x.test')
    expect(text).toContain('Admin')
    expect(spy).toHaveBeenCalledWith('t-9')
    expect(members).toHaveBeenCalledWith('t-9', { page: 0, size: 20 })
  })

  it('names a member without a name by e-mail, and without either as unnamed', async () => {
    const { wrapper } = await mountDetail({
      members: page([
        member('m-1', { displayName: null }),
        member('m-2', { displayName: null, email: null, status: 'INVITED' }),
        member('m-3', { status: 'REVOKED' }),
      ]),
    })
    const text = wrapper.text()
    expect(text).toContain('m-1@x.test')
    expect(text).toContain('Unnamed user')
    expect(text).toContain('Invited')
    expect(text).toContain('Removed')
  })

  it('says there are no members', async () => {
    const { wrapper } = await mountDetail({ members: page([], 0) })
    expect(wrapper.text()).toContain('No members')
  })

  it('offers to try the members again when they cannot be loaded', async () => {
    const { wrapper, members } = await mountDetail({ members: new ApiError(500, 'down') })
    expect(wrapper.text()).toContain('Members could not be loaded.')
    members.mockResolvedValue(page([member('m-1')]))
    await named(wrapper, 'Try again')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Person m-1'))
  })

  it('pages through the members', async () => {
    const { wrapper, members } = await mountDetail({ members: page([member('m-1')], 25) })
    expect(wrapper.text()).toContain('1–20 of 25 members')
    members.mockResolvedValue(page([member('m-2')], 25, 1))
    await wrapper.find('nav[aria-label="members pages"] button:last-of-type').trigger('click')
    await vi.waitFor(() => expect(members).toHaveBeenCalledWith('t-9', { page: 1, size: 20 }))
    await vi.waitFor(() => expect(wrapper.text()).toContain('Person m-2'))
  })

  it('shows the audit trail with readable actions and who did them', async () => {
    const { wrapper } = await mountDetail({
      audit: page([
        entry('a-1'),
        entry('a-2', { actorUserId: null, action: 'something.new' }),
        entry('a-3', { action: 'membership.added' }),
      ]),
    })
    await openTab(wrapper, 'Audit trail')
    const text = wrapper.text()
    expect(text).toContain('Tenant suspended')
    expect(text).toContain('abcdef12')
    expect(text).not.toContain('abcdef123456')
    expect(text).toContain('system')
    expect(text).toContain('something.new')
    expect(text).toContain('Member added')
  })

  it('says nothing is recorded when the audit trail is empty', async () => {
    const { wrapper } = await mountDetail({ audit: page([], 0) })
    await openTab(wrapper, 'Audit trail')
    expect(wrapper.text()).toContain('Nothing recorded yet')
  })

  it('offers to try the audit trail again', async () => {
    const { wrapper, audit } = await mountDetail({ audit: new ApiError(500, 'down') })
    await openTab(wrapper, 'Audit trail')
    await vi.waitFor(() => expect(wrapper.text()).toContain('The audit trail could not be loaded.'))
    audit.mockResolvedValue(page([entry('a-1')]))
    await named(wrapper, 'Try again')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Tenant suspended'))
  })

  it('shows the plan tab instead of the members', async () => {
    const { wrapper } = await mountDetail()
    await openTab(wrapper, 'Plan')
    expect(wrapper.text()).not.toContain('Person m-1')
  })

  it('can suspend an active tenant, and cannot activate it', async () => {
    const { wrapper } = await mountDetail()
    expect(named(wrapper, 'Rename')!.attributes('disabled')).toBeUndefined()
    expect(named(wrapper, 'Activate')).toBeUndefined()
    await named(wrapper, 'Suspend')!.trigger('click')
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    expect(pageText()).toContain('Nine Ltd')
  })

  it('can activate a suspended tenant, but not rename it', async () => {
    const { wrapper } = await mountDetail({ tenant: tenant({ status: 'SUSPENDED' }) })
    expect(wrapper.text()).toContain('Suspended')
    expect(named(wrapper, 'Suspend')).toBeUndefined()
    expect(named(wrapper, 'Rename')!.attributes('disabled')).toBeDefined()
    await named(wrapper, 'Activate')!.trigger('click')
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })

  it('offers neither action on an archived tenant', async () => {
    const { wrapper } = await mountDetail({ tenant: tenant({ status: 'ARCHIVED' }) })
    expect(wrapper.text()).toContain('Archived')
    expect(named(wrapper, 'Suspend')).toBeUndefined()
    expect(named(wrapper, 'Activate')).toBeUndefined()
  })

  it('opens the rename dialog', async () => {
    const { wrapper } = await mountDetail()
    await named(wrapper, 'Rename')!.trigger('click')
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })

  it('says there is no such tenant on a 404', async () => {
    const { wrapper } = await mountDetail({ tenant: new ApiError(404, 'none') })
    expect(wrapper.text()).toContain('No such tenant')
    expect(wrapper.text()).toContain('Back to tenants')
  })

  it('offers to try again when the tenant cannot be loaded', async () => {
    const { wrapper, tenant: spy } = await mountDetail({ tenant: new ApiError(500, 'down') })
    expect(wrapper.text()).toContain('The tenant could not be loaded.')
    spy.mockResolvedValue(tenant())
    await named(wrapper, 'Try again')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Nine Ltd'))
  })
})
