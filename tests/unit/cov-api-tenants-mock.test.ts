import { describe, expect, it } from 'vitest'
import { createMockTenants } from '@/api/mock/tenants'

function setup() {
  const startedAt = Date.UTC(2026, 0, 1, 12)
  let now = startedAt
  let sequence = 0
  const api = createMockTenants({
    startedAt,
    now: () => now,
    reply: async (value) => value,
    nextId: (prefix) => `${prefix}-${++sequence}`,
  })
  return { api, tick: (ms: number) => (now += ms) }
}
const ALL = { page: 0, size: 50 }

describe('the tenant registry mock', () => {
  it('lists newest first with the active members and plan of each', async () => {
    const { api } = setup()
    const page = await api.listTenants(ALL)
    expect(page.total).toBe(6)
    expect(page.items.map((t) => t.tenantKey)).toEqual([
      'stark-industries',
      'hooli',
      'umbrella-health',
      'initech',
      'globex',
      'acme-support',
    ])
    expect(page.items[0]).toMatchObject({ activeMembers: 1, plan: 'ENTERPRISE', status: 'ACTIVE' })
    expect(page.items.find((t) => t.tenantKey === 'hooli')?.plan).toBeNull()
  })

  it('filters by status and by a search over the name and key, and pages', async () => {
    const { api } = setup()
    expect((await api.listTenants({ ...ALL, status: 'SUSPENDED' })).items.map((t) => t.id)).toEqual(
      ['t-initech'],
    )
    expect((await api.listTenants({ ...ALL, q: '  UMBRELLA ' })).items.map((t) => t.id)).toEqual([
      't-umbrella',
    ])
    expect((await api.listTenants({ ...ALL, q: 'support' })).items.map((t) => t.id)).toEqual([
      't-acme',
    ])
    expect((await api.listTenants({ ...ALL, q: '   ' })).total).toBe(6)
    expect((await api.listTenants({ ...ALL, q: 'zzz', status: 'ACTIVE' })).items).toEqual([])
    expect(await api.listTenants({ page: 1, size: 4 })).toMatchObject({
      page: 1,
      size: 4,
      total: 6,
    })
    expect((await api.listTenants({ page: 1, size: 4 })).items).toHaveLength(2)
  })

  it('counts only active members', async () => {
    const { api } = setup()
    const members = await api.listTenantMembers('t-acme', ALL)
    members.items[0]!.status = 'REVOKED'
    // the list is the stored one: a revoked member no longer counts
    expect((await api.listTenants({ ...ALL, q: 'acme' })).items[0]?.activeMembers).toBe(0)
  })

  it('creates a tenant with its owner and two audit entries, and finds it', async () => {
    const { api, tick } = setup()
    tick(1_000)
    const input = { tenantKey: 'new-co', name: 'New Co', ownerUserId: 'u-priya' }
    const tenant = await api.createTenant(input, 'key-0001')
    expect(tenant).toMatchObject({ tenantKey: 'new-co', status: 'ACTIVE', name: 'New Co' })
    expect(await api.getTenant(tenant.id)).toBe(tenant)
    expect((await api.listTenants({ ...ALL, q: 'new-co' })).items[0]).toMatchObject({
      plan: null,
      activeMembers: 1,
    })
    const members = await api.listTenantMembers(tenant.id, ALL)
    expect(members.items).toEqual([
      expect.objectContaining({
        userId: 'u-priya',
        displayName: 'Priya Patel',
        email: 'priya@example.test',
        role: 'OWNER',
        status: 'ACTIVE',
      }),
    ])
    const audit = await api.listTenantAudit(tenant.id, ALL)
    expect(audit.items.map((a) => a.action)).toEqual(['tenant.activated', 'tenant.created'])
    expect(audit.items[0]).toMatchObject({
      actorUserId: 'u-admin',
      resourceType: 'tenant',
      resourceId: tenant.id,
    })
  })

  it('repeats a creation for the same key and request, and refuses the same key for another', async () => {
    const { api } = setup()
    const input = { tenantKey: 'new-co', name: 'New Co', ownerUserId: 'u-priya' }
    const first = await api.createTenant(input, 'key-0001')
    expect((await api.createTenant(input, 'key-0001')).id).toBe(first.id)
    expect((await api.listTenants(ALL)).total).toBe(7)
    await expect(api.createTenant({ ...input, name: 'Other' }, 'key-0001')).rejects.toMatchObject({
      status: 422,
    })
  })

  it('refuses a taken key and an owner who is not a platform user', async () => {
    const { api } = setup()
    await expect(
      api.createTenant({ tenantKey: 'hooli', name: 'Again', ownerUserId: 'u-sam' }, 'key-0002'),
    ).rejects.toMatchObject({ status: 409, message: 'The tenant key is taken' })
    await expect(
      api.createTenant({ tenantKey: 'fresh', name: 'Fresh', ownerUserId: 'u-ghost' }, 'key-0003'),
    ).rejects.toMatchObject({ status: 422 })
  })

  it('renames only an active tenant', async () => {
    const { api, tick } = setup()
    tick(5_000)
    const renamed = await api.renameTenant('t-acme', 'Acme Inc')
    expect(renamed).toMatchObject({ name: 'Acme Inc', updatedAt: Date.UTC(2026, 0, 1, 12) + 5_000 })
    expect((await api.listTenantAudit('t-acme', ALL)).items[0]?.action).toBe('tenant.updated')
    await expect(api.renameTenant('t-initech', 'X')).rejects.toMatchObject({ status: 409 })
    await expect(api.renameTenant('nope', 'X')).rejects.toMatchObject({ status: 404 })
  })

  it('suspends and activates, recording only real changes', async () => {
    const { api } = setup()
    const before = (await api.listTenantAudit('t-initech', ALL)).total
    expect((await api.suspendTenant('t-initech')).status).toBe('SUSPENDED')
    expect((await api.listTenantAudit('t-initech', ALL)).total).toBe(before)
    expect((await api.activateTenant('t-initech')).status).toBe('ACTIVE')
    expect((await api.activateTenant('t-initech')).status).toBe('ACTIVE')
    expect((await api.listTenantAudit('t-initech', ALL)).items.map((a) => a.action)).toEqual([
      'tenant.activated',
      'tenant.suspended',
      'tenant.activated',
      'tenant.created',
    ])
    await expect(api.suspendTenant('nope')).rejects.toMatchObject({ status: 404 })
    await expect(api.activateTenant('nope')).rejects.toMatchObject({ status: 404 })
  })

  it('pages members and audit entries, and refuses an unknown tenant', async () => {
    const { api } = setup()
    expect(await api.listTenantAudit('t-acme', { page: 1, size: 1 })).toMatchObject({
      page: 1,
      size: 1,
      total: 2,
    })
    expect((await api.listTenantMembers('t-acme', { page: 3, size: 5 })).items).toEqual([])
    await expect(api.listTenantMembers('nope', ALL)).rejects.toMatchObject({ status: 404 })
    await expect(api.listTenantAudit('nope', ALL)).rejects.toMatchObject({ status: 404 })
  })

  it('searches users by the start of an e-mail, needing two characters', async () => {
    const { api } = setup()
    expect((await api.searchUsers(' SA ')).map((u) => u.id)).toEqual(['u-sam'])
    expect((await api.searchUsers('o')).length).toBe(0)
    expect((await api.searchUsers('')).length).toBe(0)
    expect((await api.searchUsers('example')).length).toBe(0)
    expect((await api.searchUsers('zz')).length).toBe(0)
  })
})
