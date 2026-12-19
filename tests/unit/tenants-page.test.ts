import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { Page, TenantStatus, TenantSummary } from '@/api'
import TenantsPage from '@/pages/TenantsPage.vue'
import { mountPanel } from './dialog-helper'

afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const row = (id: string, over: Partial<TenantSummary> = {}): TenantSummary =>
  ({
    id,
    tenantKey: `key-${id}`,
    name: `Tenant ${id}`,
    status: 'ACTIVE',
    plan: 'STARTER',
    activeMembers: 3,
    createdAt: 1_000,
    ...over,
  }) as TenantSummary
const page = (items: TenantSummary[], total = items.length, pageNo = 0): Page<TenantSummary> => ({
  items,
  page: pageNo,
  size: 20,
  total,
})

async function mountTenants(result: Page<TenantSummary> | ApiError = page([row('t-1')])) {
  const list = vi
    .spyOn(api, 'listTenants')
    .mockImplementation(() =>
      result instanceof ApiError ? Promise.reject(result) : Promise.resolve(result),
    )
  const wrapper = await mountPanel(TenantsPage)
  await flushPromises()
  return { wrapper, list }
}
type Wrapper = Awaited<ReturnType<typeof mountTenants>>['wrapper']
const named = (wrapper: Wrapper, label: string) =>
  wrapper.findAll('button').find((b) => b.text() === label)

describe('TenantsPage', () => {
  it('lists the tenants with key, status, plan and members', async () => {
    const { wrapper, list } = await mountTenants(
      page([
        row('t-1'),
        row('t-2', { status: 'SUSPENDED', plan: null }),
        row('t-3', { status: 'PROVISIONING' }),
      ]),
    )
    const text = wrapper.text()
    expect(text).toContain('Tenant t-1')
    expect(text).toContain('key-t-1')
    expect(text).toContain('Active')
    expect(text).toContain('Suspended')
    expect(text).toContain('Provisioning')
    expect(text).toContain('—')
    expect(list).toHaveBeenCalledWith({ q: undefined, status: undefined, page: 0, size: 20 })
  })

  it('opens a tenant from its link', async () => {
    const { wrapper } = await mountTenants()
    await wrapper
      .findAll('a')
      .find((a) => a.text().includes('Tenant t-1'))!
      .trigger('click')
    await flushPromises()
    expect(wrapper.vm.$router.currentRoute.value.path).toBe('/tenants/t-1')
  })

  it('searches by what was typed, trimmed', async () => {
    const { wrapper, list } = await mountTenants()
    wrapper.findComponent({ name: 'PSearchField' }).vm.$emit('search', '  acme ')
    await flushPromises()
    await vi.waitFor(() =>
      expect(list).toHaveBeenLastCalledWith({ q: 'acme', status: undefined, page: 0, size: 20 }),
    )
  })

  it('filters by status, and shows all again', async () => {
    const { wrapper, list } = await mountTenants()
    const choose = (value: TenantStatus | 'ALL') =>
      wrapper.findComponent({ name: 'PSelect' }).vm.$emit('update:modelValue', value)
    choose('SUSPENDED')
    await vi.waitFor(() =>
      expect(list).toHaveBeenLastCalledWith({
        q: undefined,
        status: 'SUSPENDED',
        page: 0,
        size: 20,
      }),
    )
    choose('ALL')
    await vi.waitFor(() =>
      expect(list).toHaveBeenLastCalledWith({ q: undefined, status: undefined, page: 0, size: 20 }),
    )
  })

  it('returns to the first page when the search changes', async () => {
    const { wrapper, list } = await mountTenants(page([row('t-1')], 45))
    list.mockResolvedValue(page([row('t-2')], 45, 1))
    await wrapper.find('nav[aria-label="tenants pages"] button:last-of-type').trigger('click')
    await vi.waitFor(() =>
      expect(list).toHaveBeenLastCalledWith({ q: undefined, status: undefined, page: 1, size: 20 }),
    )
    wrapper.findComponent({ name: 'PSearchField' }).vm.$emit('search', 'x')
    await vi.waitFor(() =>
      expect(list).toHaveBeenLastCalledWith({ q: 'x', status: undefined, page: 0, size: 20 }),
    )
  })

  it('says there are no tenants yet', async () => {
    const { wrapper } = await mountTenants(page([], 0))
    expect(wrapper.text()).toContain('No tenants yet')
  })

  it('says nothing matches when a search finds nothing', async () => {
    const { wrapper, list } = await mountTenants()
    list.mockResolvedValue(page([], 0))
    wrapper.findComponent({ name: 'PSearchField' }).vm.$emit('search', 'zzz')
    await vi.waitFor(() => expect(wrapper.text()).toContain('No tenant matches'))
    expect(wrapper.text()).toContain('Try a different search or status.')
  })

  it('offers to try again when the tenants cannot be loaded', async () => {
    const { wrapper, list } = await mountTenants(new ApiError(500, 'down'))
    expect(wrapper.text()).toContain('Tenants could not be loaded.')
    list.mockResolvedValue(page([row('t-1')]))
    await named(wrapper, 'Try again')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Tenant t-1'))
  })

  it('opens the dialog to create a tenant', async () => {
    const { wrapper } = await mountTenants()
    await named(wrapper, '+ New tenant')!.trigger('click')
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })
})
