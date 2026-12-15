import { describe, expect, it } from 'vitest'
import { ApiError } from '@/api'
import { createMockApi } from '@/api/mock'
import { actionLabel, changeError, keyFromName, TENANT_KEY } from '@/features/tenants/tenants'

const NOW = Date.UTC(2026, 0, 1, 12)
const make = () => createMockApi({ delay: 0, now: () => NOW })
const KEY = 'a-key-1234'

describe('tenant helpers', () => {
  it('suggests a key the server accepts, or none', () => {
    expect(keyFromName('Acme Support!')).toBe('acme-support')
    expect(keyFromName('  Éclair & Co  ')).toBe('eclair-co')
    expect(keyFromName('123 Numbers')).toBe('')
    expect(TENANT_KEY.test(keyFromName('Acme Support!'))).toBe(true)
    expect(TENANT_KEY.test('ab')).toBe(false)
    expect(TENANT_KEY.test('Acme')).toBe(false)
  })

  it('words an audit code, and shows one it does not know as it is', () => {
    expect(actionLabel('tenant.suspended')).toBe('Tenant suspended')
    expect(actionLabel('plan.changed')).toBe('plan.changed')
  })

  it('words a refusal by what the server said', () => {
    expect(changeError(new ApiError(409, 'Only an active tenant can be renamed'), 'x')).toBe(
      'Only an active tenant can be renamed',
    )
    expect(changeError(new ApiError(403, 'secret detail'), 'x')).toBe(
      'You are not allowed to do this.',
    )
    expect(changeError(new ApiError(500, 'boom'), 'fallback')).toBe('fallback')
    expect(changeError(new Error('network'), 'fallback')).toBe('fallback')
  })
})

describe('mock tenant registry', () => {
  it('lists newest first and filters by text and status', async () => {
    const api = make()
    const all = await api.listTenants({ page: 0, size: 100 })
    expect(all.total).toBe(6)
    expect(all.items.map((t) => t.createdAt)).toEqual(
      [...all.items.map((t) => t.createdAt)].sort((a, b) => b - a),
    )
    expect(
      (await api.listTenants({ q: 'GLOBEX', page: 0, size: 20 })).items.map((t) => t.tenantKey),
    ).toEqual(['globex'])
    expect(
      (await api.listTenants({ status: 'SUSPENDED', page: 0, size: 20 })).items.map(
        (t) => t.tenantKey,
      ),
    ).toEqual(['initech'])
    const second = await api.listTenants({ page: 1, size: 4 })
    expect(second).toMatchObject({ page: 1, size: 4, total: 6 })
    expect(second.items).toHaveLength(2)
  })

  it('creates a tenant once per key and refuses what the server refuses', async () => {
    const api = make()
    const input = { tenantKey: 'new-co', name: 'New Co', ownerUserId: 'u-olive' }
    const first = await api.createTenant(input, KEY)
    expect((await api.createTenant(input, KEY)).id).toBe(first.id)
    expect((await api.listTenants({ q: 'new-co', page: 0, size: 5 })).items[0]).toMatchObject({
      activeMembers: 1,
      plan: null,
    })
    await expect(api.createTenant({ ...input, name: 'Other' }, KEY)).rejects.toMatchObject({
      status: 422,
    })
    await expect(api.createTenant(input, 'another-key-1')).rejects.toMatchObject({ status: 409 })
    await expect(
      api.createTenant({ ...input, tenantKey: 'x-co', ownerUserId: 'nobody' }, 'k-3-12345'),
    ).rejects.toMatchObject({ status: 422 })
  })

  it('suspends and activates, renames only an active tenant, and records each change', async () => {
    const api = make()
    expect((await api.suspendTenant('t-acme')).status).toBe('SUSPENDED')
    await expect(api.renameTenant('t-acme', 'New name')).rejects.toMatchObject({ status: 409 })
    expect((await api.activateTenant('t-acme')).status).toBe('ACTIVE')
    expect((await api.renameTenant('t-acme', 'New name')).name).toBe('New name')
    const audit = await api.listTenantAudit('t-acme', { page: 0, size: 20 })
    expect(audit.items.map((e) => e.action).slice(0, 3)).toEqual([
      'tenant.updated',
      'tenant.activated',
      'tenant.suspended',
    ])
    await expect(api.getTenant('nope')).rejects.toMatchObject({ status: 404 })
    await expect(api.listTenantAudit('nope', { page: 0, size: 5 })).rejects.toMatchObject({
      status: 404,
    })
  })

  it('lists members and finds users by the start of an e-mail only', async () => {
    const api = make()
    expect((await api.listTenantMembers('t-acme', { page: 0, size: 20 })).items[0]).toMatchObject({
      role: 'OWNER',
      status: 'ACTIVE',
    })
    expect((await api.searchUsers('sa')).map((u) => u.id)).toEqual(['u-sam'])
    expect(await api.searchUsers('s')).toEqual([])
    expect(await api.searchUsers('example')).toEqual([])
  })
})
