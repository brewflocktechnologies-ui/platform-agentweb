import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api'
import { setActiveTenant } from '@/api/context'
import { createHttpApi } from '@/api/http'
import { createMockApi } from '@/api/mock'
import { canTouch, isYou, roleItems, teamError } from '@/features/team/team'

const NOW = Date.UTC(2026, 0, 1, 12)
const make = () => createMockApi({ delay: 0, now: () => NOW })
const ACME = 't-acme' // Alex is OWNER
const GLOBEX = 't-globex' // ADMIN
const HOOLI = 't-hooli' // MEMBER

const status = async (promise: Promise<unknown>) => {
  try {
    await promise
  } catch (e) {
    return e instanceof ApiError ? e.status : -1
  }
  return 0
}
const team = async (api: ReturnType<typeof make>) =>
  (await api.listTeam({ page: 0, size: 100 })).items
const byEmail = async (api: ReturnType<typeof make>, email: string) =>
  (await team(api)).find((m) => m.email === email)!

afterEach(() => setActiveTenant(null))

describe('team helpers', () => {
  it('offers owner only to someone who may manage the tenant', () => {
    expect(roleItems(true).map((i) => i.value)).toEqual(['OWNER', 'ADMIN', 'MEMBER'])
    expect(roleItems(false).map((i) => i.value)).toEqual(['ADMIN', 'MEMBER'])
  })

  it('lets an admin touch no owner, and no one touch a removed member', () => {
    const base = { id: 'm', userId: 'u', displayName: null, email: null, createdAt: 0 }
    expect(canTouch({ ...base, role: 'OWNER', status: 'ACTIVE' }, false)).toBe(false)
    expect(canTouch({ ...base, role: 'OWNER', status: 'ACTIVE' }, true)).toBe(true)
    expect(canTouch({ ...base, role: 'MEMBER', status: 'ACTIVE' }, false)).toBe(true)
    expect(canTouch({ ...base, role: 'MEMBER', status: 'REVOKED' }, true)).toBe(false)
  })

  it('knows the signed-in person by id or e-mail', () => {
    const m = { id: 'm', userId: 'u1', displayName: null, email: 'A@x.io', role: 'ADMIN' as const }
    const row = { ...m, status: 'ACTIVE' as const, createdAt: 0 }
    expect(isYou(row, { id: 'u1', email: 'z' })).toBe(true)
    expect(isYou(row, { id: 'u2', email: 'a@X.io' })).toBe(true)
    expect(isYou(row, { id: 'u2', email: 'b@x.io' })).toBe(false)
    expect(isYou(row, undefined)).toBe(false)
  })

  it('words refusals', () => {
    expect(teamError(new ApiError(403, 'x'), 'f')).toBe('You are not allowed to do this.')
    expect(teamError(new ApiError(409, 'A tenant needs at least one owner'), 'f')).toBe(
      'A tenant needs at least one owner',
    )
    expect(teamError(new ApiError(422, 'x'), 'f')).toContain('unknown or not active')
    expect(teamError(new Error('net'), 'f')).toBe('f')
  })
})

describe('mock team', () => {
  it('shows the tenant and renames it, which the switcher list shows too', async () => {
    const api = make()
    setActiveTenant(ACME)
    expect(await api.getMyTenant()).toMatchObject({
      id: ACME,
      name: 'Acme Support',
      status: 'ACTIVE',
    })
    expect((await api.renameMyTenant('Acme Care')).name).toBe('Acme Care')
    expect((await api.listMyTenants()).find((t) => t.tenantId === ACME)?.name).toBe('Acme Care')
  })

  it('lets only an owner rename, and an admin or member see what their role allows', async () => {
    const api = make()
    setActiveTenant(GLOBEX)
    expect(await status(api.renameMyTenant('X'))).toBe(403)
    expect(await status(api.listTeam({ page: 0, size: 5 }))).toBe(0)
    setActiveTenant(HOOLI)
    expect(await status(api.getMyTenant())).toBe(0)
    expect(await status(api.listTeam({ page: 0, size: 5 }))).toBe(403)
    expect(await status(api.lookupUser('olive@example.test'))).toBe(403)
    expect(await status(api.addMember({ userId: 'u-sam', role: 'MEMBER' }))).toBe(403)
  })

  it('pages the team and keeps each tenant apart', async () => {
    const api = make()
    setActiveTenant(ACME)
    const page = await api.listTeam({ page: 0, size: 3 })
    expect(page).toMatchObject({ page: 0, size: 3, total: 4 })
    expect(page.items).toHaveLength(3)
    setActiveTenant(GLOBEX)
    expect((await team(api)).map((m) => m.userId)).not.toContain('u-priya')
  })

  it('finds a person only by their whole address, in any case', async () => {
    const api = make()
    setActiveTenant(ACME)
    const hit = await api.lookupUser('  OLIVE@example.TEST ')
    expect(hit).toMatchObject({ id: 'u-olive', email: 'olive@example.test' })
    expect(await api.lookupUser('olive@example')).toBeNull()
    expect(await api.lookupUser('olive')).toBeNull()
    expect(await api.lookupUser('')).toBeNull()
  })

  it('adds a member once, refuses another role for the same person, and an unknown user', async () => {
    const api = make()
    setActiveTenant(ACME)
    const omar = await api.lookupUser('omar@example.test')
    expect(omar).not.toBeNull()
    const added = await api.addMember({ userId: omar!.id, role: 'MEMBER' })
    expect(added).toMatchObject({ role: 'MEMBER', status: 'ACTIVE', email: 'omar@example.test' })
    const again = await api.addMember({ userId: omar!.id, role: 'MEMBER' })
    expect(again.id).toBe(added.id)
    expect((await team(api)).filter((m) => m.userId === omar!.id)).toHaveLength(1)
    expect(await status(api.addMember({ userId: omar!.id, role: 'ADMIN' }))).toBe(409)
    expect(await status(api.addMember({ userId: 'u-nobody', role: 'MEMBER' }))).toBe(422)
  })

  it('lets only an owner add or promote to owner, and touch an owner', async () => {
    const api = make()
    setActiveTenant(GLOBEX)
    expect(await status(api.addMember({ userId: 'u-priya', role: 'OWNER' }))).toBe(403)
    const sam = await byEmail(api, 'sam@example.test')
    expect(await status(api.changeMemberRole(sam.id, 'OWNER'))).toBe(403)
    const omar = await byEmail(api, 'omar@example.test')
    expect(await status(api.changeMemberRole(omar.id, 'MEMBER'))).toBe(403)
    expect(await status(api.removeMember(omar.id))).toBe(403)
    expect(await status(api.addMember({ userId: 'u-priya', role: 'ADMIN' }))).toBe(0)
    expect((await api.changeMemberRole(sam.id, 'ADMIN')).role).toBe('ADMIN')
  })

  it('changes a role, and refuses an unknown membership', async () => {
    const api = make()
    setActiveTenant(ACME)
    const sam = await byEmail(api, 'sam@example.test')
    expect((await api.changeMemberRole(sam.id, 'OWNER')).role).toBe('OWNER')
    expect(await status(api.changeMemberRole('nope', 'MEMBER'))).toBe(404)
    expect(await status(api.removeMember('nope'))).toBe(404)
  })

  it('keeps at least one owner', async () => {
    const api = make()
    setActiveTenant(ACME)
    const alex = await byEmail(api, 'alex@brewflock.ai')
    expect(await status(api.changeMemberRole(alex.id, 'ADMIN'))).toBe(409)
    expect(await status(api.removeMember(alex.id))).toBe(409)
    const sam = await byEmail(api, 'sam@example.test')
    await api.changeMemberRole(sam.id, 'OWNER')
    expect((await api.changeMemberRole(alex.id, 'ADMIN')).role).toBe('ADMIN')
    expect(await status(api.removeMember(sam.id))).toBe(409)
  })

  it('removes a member, who stays as removed, and brings them back when added again', async () => {
    const api = make()
    setActiveTenant(ACME)
    const sam = await byEmail(api, 'sam@example.test')
    expect((await api.removeMember(sam.id)).status).toBe('REVOKED')
    expect((await api.removeMember(sam.id)).status).toBe('REVOKED')
    expect((await byEmail(api, 'sam@example.test')).status).toBe('REVOKED')
    expect(await status(api.changeMemberRole(sam.id, 'ADMIN'))).toBe(409)
    const back = await api.addMember({ userId: sam.userId, role: 'ADMIN' })
    expect(back).toMatchObject({ id: sam.id, status: 'ACTIVE', role: 'ADMIN' })
    expect((await team(api)).filter((m) => m.userId === sam.userId)).toHaveLength(1)
  })
})

describe('HTTP team calls', () => {
  const RAW = {
    id: 'm1',
    userId: 'u1',
    role: 'ADMIN',
    status: 'ACTIVE',
    createdAt: '2026-01-01T12:00:00Z',
  }
  function client(response: { status?: number; body?: unknown }) {
    const fetcher = vi.fn(async () =>
      Response.json(response.body ?? {}, { status: response.status ?? 200 }),
    )
    const api = createHttpApi({
      bffBase: '/bff',
      onUnauthorized: vi.fn(),
      fetcher: fetcher as unknown as typeof fetch,
    })
    const sent = () => {
      const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
      return { url, init, headers: init.headers as Record<string, string> }
    }
    return { api, sent }
  }
  const UUID = 'b5b7a8de-6f2a-4d3a-9d0e-2f8a5c1c0001'
  afterEach(() => {
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
  })

  it('reads the tenant and the team in the selected tenant, with dates as milliseconds', async () => {
    setActiveTenant(UUID)
    const t = client({
      body: {
        id: UUID,
        tenantKey: 'k',
        name: 'N',
        status: 'ACTIVE',
        createdAt: RAW.createdAt,
        updatedAt: RAW.createdAt,
      },
    })
    expect((await t.api.getMyTenant!()).createdAt).toBe(Date.UTC(2026, 0, 1, 12))
    expect(t.sent().url).toBe('/bff/api/v1/tenant')
    expect(t.sent().headers['X-Tenant-ID']).toBe(UUID)

    const l = client({
      body: {
        items: [{ ...RAW, displayName: 'A', email: 'a@x.io', revokedAt: null }],
        page: 1,
        size: 20,
        total: 21,
      },
    })
    const page = await l.api.listTeam!({ page: 1, size: 20 })
    expect(l.sent().url).toBe('/bff/api/v1/memberships?page=1&size=20')
    expect(l.sent().headers['X-Tenant-ID']).toBe(UUID)
    expect(page.items[0]).toEqual({
      ...RAW,
      displayName: 'A',
      email: 'a@x.io',
      createdAt: Date.UTC(2026, 0, 1, 12),
    })
  })

  it('renames with PATCH /v1/tenant', async () => {
    setActiveTenant(UUID)
    const c = client({
      body: {
        id: UUID,
        tenantKey: 'k',
        name: 'New',
        status: 'ACTIVE',
        createdAt: RAW.createdAt,
        updatedAt: RAW.createdAt,
      },
    })
    await c.api.renameMyTenant!('New')
    const call = c.sent()
    expect(call.url).toBe('/bff/api/v1/tenant')
    expect(call.init.method).toBe('PATCH')
    expect(JSON.parse(String(call.init.body))).toEqual({ name: 'New' })
    expect(call.headers['X-Tenant-ID']).toBe(UUID)
  })

  it('looks a person up by whole e-mail, and treats 404 as no one', async () => {
    setActiveTenant(UUID)
    const hit = client({ body: { id: 'u1', displayName: 'A', email: 'a+b@x.io' } })
    expect(await hit.api.lookupUser!('a+b@x.io')).toEqual({
      id: 'u1',
      displayName: 'A',
      email: 'a+b@x.io',
    })
    expect(hit.sent().url).toBe('/bff/api/v1/memberships/lookup?email=a%2Bb%40x.io')
    expect(hit.sent().headers['X-Tenant-ID']).toBe(UUID)

    const none = client({ status: 404, body: { detail: 'No such user' } })
    expect(await none.api.lookupUser!('nobody@x.io')).toBeNull()
    const refused = client({ status: 403, body: { detail: 'no' } })
    await expect(refused.api.lookupUser!('a@x.io')).rejects.toMatchObject({ status: 403 })
  })

  it('adds, re-roles and removes a member with names left empty when the server omits them', async () => {
    setActiveTenant(UUID)
    const add = client({ body: RAW })
    expect(await add.api.addMember!({ userId: 'u1', role: 'ADMIN' })).toMatchObject({
      displayName: null,
      email: null,
      role: 'ADMIN',
    })
    expect(add.sent().url).toBe('/bff/api/v1/memberships')
    expect(add.sent().init.method).toBe('POST')
    expect(JSON.parse(String(add.sent().init.body))).toEqual({ userId: 'u1', role: 'ADMIN' })
    expect(add.sent().headers['X-Tenant-ID']).toBe(UUID)

    const role = client({ body: RAW })
    await role.api.changeMemberRole!('m 1', 'MEMBER')
    expect(role.sent().url).toBe('/bff/api/v1/memberships/m%201')
    expect(role.sent().init.method).toBe('PATCH')
    expect(JSON.parse(String(role.sent().init.body))).toEqual({ role: 'MEMBER' })

    const del = client({ body: { ...RAW, status: 'REVOKED' } })
    expect((await del.api.removeMember!('m1')).status).toBe('REVOKED')
    expect(del.sent().url).toBe('/bff/api/v1/memberships/m1')
    expect(del.sent().init.method).toBe('DELETE')
    expect(del.sent().headers['X-Tenant-ID']).toBe(UUID)
  })

  it('refuses to call without a selected tenant', async () => {
    const c = client({ body: {} })
    await expect(c.api.listTeam!({ page: 0, size: 20 })).rejects.toMatchObject({ status: 400 })
  })
})
