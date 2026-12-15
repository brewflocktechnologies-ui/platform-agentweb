import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setActiveTenant } from '@/api/context'
import { createHttpApi } from '@/api/http'
import { createMockApi } from '@/api/mock'
import { actionText, orgsError } from '@/features/orgs/orgs'
import { ApiError } from '@/api'

const make = () => createMockApi({ delay: 0, now: () => Date.UTC(2026, 0, 1, 12) })
const KEY = 'org-key-1234'
const ALL = { page: 0, size: 100 }

beforeEach(() => setActiveTenant('t-acme'))
afterEach(() => setActiveTenant(null))

async function acme() {
  const api = make()
  const orgs = (await api.listOrganizations(ALL)).items
  const emea = orgs.find((o) => o.name === 'Support EMEA')!
  const billing = orgs.find((o) => o.name === 'Billing')!
  const workspaces = (await api.listWorkspaces(emea.id, ALL)).items
  return { api, emea, billing, tier1: workspaces.find((w) => w.name === 'Tier 1')! }
}

describe('orgs helpers', () => {
  it('says archiving is final and words refusals', () => {
    expect(actionText('archive', 'Billing').description).toContain('final')
    expect(orgsError(new ApiError(403, 'x'), 'f')).toBe('You are not allowed to do this.')
    expect(orgsError(new ApiError(409, 'It is not active'), 'f')).toBe('It is not active')
    expect(orgsError(new ApiError(500, 'x'), 'f')).toBe('f')
  })
})

describe('mock organizations', () => {
  it('seeds each tenant and shows a member only their own', async () => {
    const { api } = await acme()
    expect((await api.listOrganizations(ALL)).total).toBe(2)
    expect((await api.listMyWorkspaces(ALL)).items.map((w) => w.name)).toEqual(['Tier 1'])
    setActiveTenant('t-globex')
    expect((await api.listOrganizations(ALL)).items.map((o) => o.name)).toEqual([
      'Globex Operations',
    ])
    setActiveTenant('t-hooli')
    expect((await api.listOrganizations(ALL)).items.map((o) => o.name)).toEqual(['Hooli Support'])
  })

  it('refuses a member everything an administrator may do', async () => {
    const { api } = await acme()
    setActiveTenant('t-hooli')
    const [org] = (await api.listOrganizations(ALL)).items
    await expect(api.createOrganization('X', KEY)).rejects.toMatchObject({ status: 403 })
    await expect(api.renameOrganization(org!.id, 'X')).rejects.toMatchObject({ status: 403 })
    await expect(api.setUnitStatus('organizations', org!.id, 'suspend')).rejects.toMatchObject({
      status: 403,
    })
    await expect(api.listUnitMembers('organizations', org!.id, ALL)).rejects.toMatchObject({
      status: 403,
    })
    await expect(api.listPeopleToAdd(ALL)).rejects.toMatchObject({ status: 403 })
  })

  it('does not show a member an organization they are not in', async () => {
    const api = make()
    setActiveTenant('t-acme')
    const { id } = (await api.listOrganizations(ALL)).items[0]!
    setActiveTenant('t-hooli')
    await expect(api.getOrganization(id)).rejects.toMatchObject({ status: 404 })
    const legal = (await api.listOrganizations(ALL)).items
    expect(legal).toHaveLength(1)
  })

  it('creates once per key, refuses another name on the same key and a bad key', async () => {
    const { api } = await acme()
    const first = await api.createOrganization('Sales', KEY)
    expect((await api.createOrganization('Sales', KEY)).id).toBe(first.id)
    expect((await api.listOrganizations(ALL)).total).toBe(3)
    await expect(api.createOrganization('Other', KEY)).rejects.toMatchObject({ status: 422 })
    await expect(api.createOrganization('Short', 'abc')).rejects.toMatchObject({ status: 400 })
    await expect(api.createOrganization('  ', 'another-key-1')).rejects.toMatchObject({
      status: 400,
    })
  })

  it('renames only an active organization and archiving is final', async () => {
    const { api, billing } = await acme()
    expect((await api.renameOrganization(billing.id, 'Invoices')).name).toBe('Invoices')
    expect((await api.setUnitStatus('organizations', billing.id, 'suspend')).status).toBe(
      'SUSPENDED',
    )
    await expect(api.renameOrganization(billing.id, 'X')).rejects.toMatchObject({ status: 409 })
    expect((await api.setUnitStatus('organizations', billing.id, 'activate')).status).toBe('ACTIVE')
    expect((await api.setUnitStatus('organizations', billing.id, 'archive')).status).toBe(
      'ARCHIVED',
    )
    // Asking for the state it has changes nothing; anything else is refused.
    expect((await api.setUnitStatus('organizations', billing.id, 'archive')).status).toBe(
      'ARCHIVED',
    )
    await expect(api.setUnitStatus('organizations', billing.id, 'activate')).rejects.toMatchObject({
      status: 409,
    })
    await expect(api.renameOrganization(billing.id, 'X')).rejects.toMatchObject({ status: 409 })
    await expect(api.getOrganization('nope')).rejects.toMatchObject({ status: 404 })
  })
})

describe('mock workspaces', () => {
  it('creates a workspace once per key, only in an active organization', async () => {
    const { api, emea, billing } = await acme()
    const first = await api.createWorkspace(emea.id, 'Tier 3', KEY)
    expect((await api.createWorkspace(emea.id, 'Tier 3', KEY)).id).toBe(first.id)
    await expect(api.createWorkspace(emea.id, 'Tier 4', KEY)).rejects.toMatchObject({ status: 422 })
    expect((await api.listWorkspaces(emea.id, ALL)).total).toBe(3)
    await api.setUnitStatus('organizations', billing.id, 'suspend')
    await expect(api.createWorkspace(billing.id, 'Late', 'other-key-1')).rejects.toMatchObject({
      status: 409,
    })
  })

  it('renames, suspends and archives a workspace; archived is final', async () => {
    const { api, tier1 } = await acme()
    expect((await api.renameWorkspace(tier1.id, 'First line')).name).toBe('First line')
    await api.setUnitStatus('workspaces', tier1.id, 'archive')
    await expect(api.renameWorkspace(tier1.id, 'X')).rejects.toMatchObject({ status: 409 })
    await expect(api.setUnitStatus('workspaces', tier1.id, 'suspend')).rejects.toMatchObject({
      status: 409,
    })
    expect((await api.getWorkspace(tier1.id)).status).toBe('ARCHIVED')
  })
})

describe('mock unit members', () => {
  it('lists the tenant team to add and refuses people outside it', async () => {
    const { api, billing } = await acme()
    expect((await api.listPeopleToAdd(ALL)).items.map((p) => p.userId)).toContain('u-sam')
    await expect(
      api.addUnitMember('organizations', billing.id, { userId: 'u-omar', role: 'MEMBER' }),
    ).rejects.toMatchObject({ status: 422 })
  })

  it('adds once, keeps a repeat unchanged, refuses another role, re-activates a revoked member', async () => {
    const { api, billing } = await acme()
    const added = await api.addUnitMember('organizations', billing.id, {
      userId: 'u-sam',
      role: 'MEMBER',
    })
    const again = await api.addUnitMember('organizations', billing.id, {
      userId: 'u-sam',
      role: 'MEMBER',
    })
    expect(again.id).toBe(added.id)
    expect((await api.listUnitMembers('organizations', billing.id, ALL)).total).toBe(2)
    await expect(
      api.addUnitMember('organizations', billing.id, { userId: 'u-sam', role: 'ADMIN' }),
    ).rejects.toMatchObject({ status: 409 })
    expect(
      (await api.changeUnitMemberRole('organizations', billing.id, added.id, 'ADMIN')).role,
    ).toBe('ADMIN')
    expect((await api.removeUnitMember('organizations', billing.id, added.id)).status).toBe(
      'REVOKED',
    )
    expect((await api.removeUnitMember('organizations', billing.id, added.id)).status).toBe(
      'REVOKED',
    )
    await expect(
      api.changeUnitMemberRole('organizations', billing.id, added.id, 'MEMBER'),
    ).rejects.toMatchObject({ status: 409 })
    const back = await api.addUnitMember('organizations', billing.id, {
      userId: 'u-sam',
      role: 'MEMBER',
    })
    expect(back).toMatchObject({ id: added.id, status: 'ACTIVE' })
  })

  it('needs organization membership for a workspace, and revoking it revokes the workspaces', async () => {
    const { api, emea, tier1 } = await acme()
    // Priya is in the tenant but not in Support EMEA.
    await expect(
      api.addUnitMember('workspaces', tier1.id, { userId: 'u-priya', role: 'MEMBER' }),
    ).rejects.toMatchObject({ status: 422 })
    const orgMembers = (await api.listUnitMembers('organizations', emea.id, ALL)).items
    const sam = orgMembers.find((m) => m.userId === 'u-sam')!
    await api.removeUnitMember('organizations', emea.id, sam.id)
    const wsMembers = (await api.listUnitMembers('workspaces', tier1.id, ALL)).items
    expect(wsMembers.find((m) => m.userId === 'u-sam')?.status).toBe('REVOKED')
    await expect(
      api.addUnitMember('workspaces', tier1.id, { userId: 'u-sam', role: 'MEMBER' }),
    ).rejects.toMatchObject({ status: 422 })
  })

  it('refuses new members and role changes in an archived unit but still allows removing', async () => {
    const { api, billing } = await acme()
    const [first] = (await api.listUnitMembers('organizations', billing.id, ALL)).items
    await api.setUnitStatus('organizations', billing.id, 'archive')
    await expect(
      api.addUnitMember('organizations', billing.id, { userId: 'u-sam', role: 'MEMBER' }),
    ).rejects.toMatchObject({ status: 409 })
    await expect(
      api.changeUnitMemberRole('organizations', billing.id, first!.id, 'ADMIN'),
    ).rejects.toMatchObject({ status: 409 })
    expect((await api.removeUnitMember('organizations', billing.id, first!.id)).status).toBe(
      'REVOKED',
    )
  })
})

describe('HTTP orgs calls', () => {
  const RAW = { id: 'o1', name: 'N', status: 'ACTIVE', createdAt: '2026-01-01T12:00:00Z' }
  function client(body: unknown = RAW) {
    const fetcher = vi.fn(async () => Response.json(body))
    const api = createHttpApi({
      bffBase: '/bff',
      onUnauthorized: vi.fn(),
      fetcher: fetcher as unknown as typeof fetch,
    }) as Required<ReturnType<typeof createHttpApi>>
    const sent = () => {
      const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
      return { url, init, headers: init.headers as Record<string, string> }
    }
    return { api, sent }
  }

  it('lists with paging in the tenant and turns dates into milliseconds', async () => {
    setActiveTenant('tenant-1')
    const { api, sent } = client({ items: [RAW], page: 1, size: 5, total: 6 })
    const page = await api.listOrganizations({ page: 1, size: 5 })
    expect(sent().url).toBe('/bff/api/v1/organizations?page=1&size=5')
    expect(sent().headers['X-Tenant-ID']).toBe('tenant-1')
    expect(page.items[0]?.createdAt).toBe(Date.UTC(2026, 0, 1, 12))
  })

  it('creates with the Idempotency-Key and the name', async () => {
    setActiveTenant('tenant-1')
    const { api, sent } = client()
    await api.createWorkspace('org 1', 'Tier 3', KEY)
    expect(sent().url).toBe('/bff/api/v1/organizations/org%201/workspaces')
    expect(sent().init.method).toBe('POST')
    expect(sent().init.body).toBe(JSON.stringify({ name: 'Tier 3' }))
    expect(sent().headers['Idempotency-Key']).toBe(KEY)
    expect(sent().headers['X-Tenant-ID']).toBe('tenant-1')
  })

  it('changes status, members and roles on the paths the server has', async () => {
    setActiveTenant('tenant-1')
    const status = client()
    await status.api.setUnitStatus('workspaces', 'w1', 'archive')
    expect(status.sent().url).toBe('/bff/api/v1/workspaces/w1/archive')
    expect(status.sent().init.method).toBe('POST')

    const add = client()
    await add.api.addUnitMember('organizations', 'o1', { userId: 'u1', role: 'ADMIN' })
    expect(add.sent().url).toBe('/bff/api/v1/organizations/o1/memberships')
    expect(add.sent().init.body).toBe(JSON.stringify({ userId: 'u1', role: 'ADMIN' }))

    const role = client()
    await role.api.changeUnitMemberRole('workspaces', 'w1', 'm1', 'MEMBER')
    expect(role.sent().url).toBe('/bff/api/v1/workspaces/w1/memberships/m1')
    expect(role.sent().init.method).toBe('PATCH')

    const remove = client()
    await remove.api.removeUnitMember('workspaces', 'w1', 'm1')
    expect(remove.sent().init.method).toBe('DELETE')

    const mine = client({ items: [], page: 0, size: 20, total: 0 })
    await mine.api.listMyWorkspaces({ page: 0, size: 20 })
    expect(mine.sent().url).toBe('/bff/api/v1/me/workspaces?page=0&size=20')

    const people = client({ items: [], page: 0, size: 100, total: 0 })
    await people.api.listPeopleToAdd({ page: 0, size: 100 })
    expect(people.sent().url).toBe('/bff/api/v1/memberships?page=0&size=100')
  })
})
