import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getActiveTenant, setActiveTenant } from '@/api/context'
import { createHttpCore } from '@/api/httpCore'
import { createMockApi } from '@/api/mock'
import { roleCan } from '@/api/permissions'
import { queryClient } from '@/queries/client'
import { scoped } from '@/queries/keys'
import { useTenantStore } from '@/stores/tenant'

describe('what a role may do', () => {
  it('lets an owner do everything, an admin everything but manage the tenant, a member only read', () => {
    expect(roleCan('OWNER', 'tenant.manage')).toBe(true)
    expect(roleCan('ADMIN', 'member.manage')).toBe(true)
    expect(roleCan('ADMIN', 'tenant.manage')).toBe(false)
    expect(roleCan('MEMBER', 'tenant.read')).toBe(true)
    expect(roleCan('MEMBER', 'member.manage')).toBe(false)
    expect(roleCan(undefined, 'tenant.read')).toBe(false)
  })
})

describe('the tenant store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    setActiveTenant(null)
    queryClient.clear()
  })

  it('tells the API layer which tenant, and keeps only its id', () => {
    const store = useTenantStore()
    store.select('t-1')
    expect(getActiveTenant()).toBe('t-1')
    expect(JSON.parse(localStorage.getItem('bf-tenant') ?? '{}')).toEqual({ id: 't-1' })
  })

  it('empties the cache when the tenant changes, and not when it stays', () => {
    const store = useTenantStore()
    store.select('t-1')
    queryClient.setQueryData(scoped('t-1', 'team'), ['member'])
    store.select('t-1')
    expect(queryClient.getQueryData(scoped('t-1', 'team'))).toEqual(['member'])
    store.select('t-2')
    expect(queryClient.getQueryData(scoped('t-1', 'team'))).toBeUndefined()
  })

  it('keeps the chosen tenant while the person belongs to it, else takes the first, else none', () => {
    const store = useTenantStore()
    store.ensure(['a', 'b'])
    expect(store.activeId).toBe('a')
    store.select('b')
    store.ensure(['a', 'b'])
    expect(store.activeId).toBe('b')
    store.ensure(['a'])
    expect(store.activeId).toBe('a')
    store.ensure([])
    expect(store.activeId).toBeNull()
  })

  it('leaves nothing chosen after sign-out', () => {
    const store = useTenantStore()
    store.select('t-1')
    store.reset()
    expect(store.activeId).toBeNull()
    expect(getActiveTenant()).toBeNull()
    expect(localStorage.getItem('bf-tenant')).toBeNull()
  })
})

describe('the HTTP client and the tenant', () => {
  const make = () => {
    const fetcher = vi.fn(async () => Response.json({}))
    const core = createHttpCore({
      bffBase: '/bff',
      onUnauthorized: () => undefined,
      fetcher: fetcher as unknown as typeof fetch,
    })
    const headers = () =>
      (fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<
        string,
        string
      >
    return { core, fetcher, headers }
  }

  it('sends X-Tenant-ID on a tenant call, from the one place that knows it', async () => {
    setActiveTenant('11111111-1111-4111-8111-111111111111')
    const { core, headers } = make()
    await core.call('GET', '/v1/memberships', { tenant: true })
    expect(headers()['X-Tenant-ID']).toBe('11111111-1111-4111-8111-111111111111')
  })

  it('sends no tenant header on a call outside any tenant', async () => {
    setActiveTenant('t-1')
    const { core, headers } = make()
    await core.call('GET', '/v1/me/tenants')
    expect(headers()['X-Tenant-ID']).toBeUndefined()
  })

  it('refuses a tenant call when no tenant is selected, without calling the server', async () => {
    setActiveTenant(null)
    const { core, fetcher } = make()
    await expect(core.call('GET', '/v1/memberships', { tenant: true })).rejects.toMatchObject({
      status: 400,
    })
    expect(fetcher).not.toHaveBeenCalled()
  })
})

describe('the mock world', () => {
  it('lists the tenants the person belongs to, with roles', async () => {
    const api = createMockApi({ delay: 0 })
    const mine = await api.listMyTenants()
    expect(mine.map((t) => t.role)).toEqual(['OWNER', 'ADMIN', 'MEMBER'])
  })
})
