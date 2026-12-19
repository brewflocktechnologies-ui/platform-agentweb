import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setActiveTenant } from '@/api/context'
import { createHttpApi } from '@/api/http'

const NOW = Date.UTC(2026, 0, 1, 12)
const WHEN = '2026-01-01T12:00:00Z'
const TENANT = {
  id: 't',
  tenantKey: 'k',
  name: 'N',
  status: 'ACTIVE',
  createdAt: WHEN,
  updatedAt: WHEN,
}
const dated = (extra: Record<string, unknown> = {}) => ({
  id: 'x-1',
  name: 'X',
  status: 'ACTIVE',
  createdAt: WHEN,
  ...extra,
})
const page = (...items: unknown[]) => ({ items, page: 0, size: 20, total: items.length })

beforeEach(() => setActiveTenant('t-acme'))
afterEach(() => setActiveTenant(null))

/** An HTTP client whose server answers every call with `body`; `calls` has what was sent. */
function client(body: unknown) {
  const calls: Array<{
    method: string
    url: string
    headers: Record<string, string>
    body?: unknown
  }> = []
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({
      method: String(init.method),
      url,
      headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    })
    return Response.json(body)
  })
  const api = createHttpApi({
    bffBase: '/bff',
    onUnauthorized: vi.fn(),
    fetcher: fetcher as unknown as typeof fetch,
  })
  return { api, calls }
}

describe('tenant registry over HTTP', () => {
  it('lists the tenants of the signed-in person', async () => {
    const { api, calls } = client({ items: [{ tenantId: 't', name: 'N' }] })
    expect(await api.listMyTenants!()).toEqual([{ tenantId: 't', name: 'N' }])
    expect(calls[0]!.url).toBe('/bff/api/v1/me/tenants?size=100')
  })

  it('renames, suspends and activates a tenant', async () => {
    const { api, calls } = client(TENANT)
    expect((await api.renameTenant!('t/1', 'New'))!.createdAt).toBe(NOW)
    expect(calls[0]).toMatchObject({
      method: 'PATCH',
      url: '/bff/api/v1/tenants/t%2F1',
      body: { name: 'New' },
    })
    await api.suspendTenant!('t')
    await api.activateTenant!('t')
    expect(calls.map((c) => `${c.method} ${c.url}`).slice(1)).toEqual([
      'POST /bff/api/v1/tenants/t/suspend',
      'POST /bff/api/v1/tenants/t/activate',
    ])
  })

  it('reads a tenant, its members and its audit trail with real dates', async () => {
    const one = client(TENANT)
    expect((await one.api.getTenant!('t'))!.updatedAt).toBe(NOW)
    const members = client(page({ id: 'm', createdAt: WHEN }))
    const m = await members.api.listTenantMembers!('t', { page: 1, size: 5 })
    expect(m.items[0]!.createdAt).toBe(NOW)
    expect(members.calls[0]!.url).toBe('/bff/api/v1/tenants/t/memberships?page=1&size=5')
    const audit = client(page({ id: 'a', createdAt: WHEN }))
    const a = await audit.api.listTenantAudit!('t', { page: 0, size: 20 })
    expect(a.items[0]!.createdAt).toBe(NOW)
    expect(audit.calls[0]!.url).toContain('/tenants/t/audit')
  })

  it('finds users by trimmed text', async () => {
    const { api, calls } = client({ items: [{ userId: 'u' }] })
    expect(await api.searchUsers!(' sam ')).toEqual([{ userId: 'u' }])
    expect(calls[0]!.url).toBe('/bff/api/v1/platform/users?q=sam')
  })
})

describe('organizations and workspaces over HTTP', () => {
  const paged = { page: 0, size: 20 }

  it('lists, creates, reads and renames organizations in the selected tenant', async () => {
    const { api, calls } = client(page(dated()))
    expect((await api.listOrganizations!(paged)).items[0]!.createdAt).toBe(NOW)
    const one = client(dated())
    expect((await one.api.createOrganization!('Acme', 'key-1'))!.createdAt).toBe(NOW)
    expect(one.calls[0]).toMatchObject({
      method: 'POST',
      url: '/bff/api/v1/organizations',
      body: { name: 'Acme' },
    })
    expect(one.calls[0]!.headers['Idempotency-Key']).toBe('key-1')
    expect(one.calls[0]!.headers['X-Tenant-ID']).toBe('t-acme')
    await one.api.getOrganization!('o/1')
    await one.api.renameOrganization!('o-1', 'Renamed')
    expect(one.calls.slice(1).map((c) => `${c.method} ${c.url}`)).toEqual([
      'GET /bff/api/v1/organizations/o%2F1',
      'PATCH /bff/api/v1/organizations/o-1',
    ])
    expect(calls[0]!.url).toBe('/bff/api/v1/organizations?page=0&size=20')
  })

  it('lists, creates, reads and renames workspaces', async () => {
    const { api, calls } = client(page(dated()))
    expect((await api.listWorkspaces!('o-1', paged)).items).toHaveLength(1)
    expect((await api.listMyWorkspaces!(paged)).items).toHaveLength(1)
    const one = client(dated())
    await one.api.createWorkspace!('o-1', 'Support', 'key-2')
    await one.api.getWorkspace!('w-1')
    await one.api.renameWorkspace!('w-1', 'Help')
    expect(calls.map((c) => c.url)).toEqual([
      '/bff/api/v1/organizations/o-1/workspaces?page=0&size=20',
      '/bff/api/v1/me/workspaces?page=0&size=20',
    ])
    expect(one.calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'POST /bff/api/v1/organizations/o-1/workspaces',
      'GET /bff/api/v1/workspaces/w-1',
      'PATCH /bff/api/v1/workspaces/w-1',
    ])
    expect(one.calls[0]!.headers['Idempotency-Key']).toBe('key-2')
  })

  it('changes the status of a unit and manages its members', async () => {
    const { api, calls } = client(dated())
    await api.setUnitStatus!('workspaces', 'w-1', 'suspend')
    await api.addUnitMember!('organizations', 'o-1', { userId: 'u', role: 'ADMIN' } as never)
    await api.changeUnitMemberRole!('workspaces', 'w-1', 'm/1', 'MEMBER' as never)
    await api.removeUnitMember!('workspaces', 'w-1', 'm-1')
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'POST /bff/api/v1/workspaces/w-1/suspend',
      'POST /bff/api/v1/organizations/o-1/memberships',
      'PATCH /bff/api/v1/workspaces/w-1/memberships/m%2F1',
      'DELETE /bff/api/v1/workspaces/w-1/memberships/m-1',
    ])
    expect(calls[2]!.body).toEqual({ role: 'MEMBER' })
  })

  it('lists the members of a unit and the people who could be added', async () => {
    const { api, calls } = client(page({ id: 'm', createdAt: WHEN }))
    expect((await api.listUnitMembers!('organizations', 'o-1', paged)).items[0]!.createdAt).toBe(
      NOW,
    )
    expect((await api.listPeopleToAdd!(paged)).items[0]!.createdAt).toBe(NOW)
    expect(calls.map((c) => c.url)).toEqual([
      '/bff/api/v1/organizations/o-1/memberships?page=0&size=20',
      '/bff/api/v1/memberships?page=0&size=20',
    ])
  })

  it('refuses a tenant call when no tenant is selected', async () => {
    setActiveTenant(null)
    const { api, calls } = client(page())
    await expect(api.listOrganizations!(paged)).rejects.toMatchObject({ status: 400 })
    expect(calls).toHaveLength(0)
  })
})
