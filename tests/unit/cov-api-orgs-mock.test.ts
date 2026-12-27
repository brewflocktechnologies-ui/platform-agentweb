import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setActiveTenant } from '@/api/context'
import { createOrgsMock } from '@/api/areas/orgs.mock'
import { createWorld, type MockEnv } from '@/api/mock/world'

const ALL = { page: 0, size: 50 }

function setup() {
  const now = Date.UTC(2026, 0, 1, 12)
  let sequence = 0
  const env: MockEnv = {
    startedAt: now,
    now: () => now,
    reply: async (value) => value,
    nextId: (prefix) => `${prefix}-${++sequence}`,
  }
  const world = createWorld(env)
  const api = createOrgsMock(env, world)
  /** Looks an organization or workspace up by name in the selected tenant. */
  const orgNamed = async (name: string) =>
    (await api.listOrganizations(ALL)).items.find((o) => o.name === name)!
  const workspaceNamed = async (name: string) => {
    for (const o of (await api.listOrganizations(ALL)).items) {
      const found = (await api.listWorkspaces(o.id, ALL)).items.find((w) => w.name === name)
      if (found) return found
    }
    throw new Error(`no workspace ${name}`)
  }
  return { api, world, orgNamed, workspaceNamed }
}

const refusal = (status: number, message?: string | RegExp) =>
  expect.objectContaining({
    name: 'ApiError',
    status,
    ...(message
      ? { message: typeof message === 'string' ? message : expect.stringMatching(message) }
      : {}),
  })

beforeEach(() => setActiveTenant('t-acme'))
afterEach(() => setActiveTenant(null))

describe('what each role sees', () => {
  it('shows an owner every organization and workspace, newest first', async () => {
    const { api, orgNamed } = setup()
    const orgs = await api.listOrganizations(ALL)
    expect(orgs.items.map((o) => o.name)).toEqual(['Billing', 'Support EMEA'])
    const emea = await orgNamed('Support EMEA')
    expect((await api.listWorkspaces(emea.id, ALL)).items.map((w) => w.name)).toEqual([
      'Tier 2',
      'Tier 1',
    ])
    expect((await api.getOrganization(emea.id)).name).toBe('Support EMEA')
  })

  it('shows a plain member only what they belong to, and refuses the rest', async () => {
    const { api } = setup()
    setActiveTenant('t-hooli')
    const orgs = await api.listOrganizations(ALL)
    expect(orgs.items.map((o) => o.name)).toEqual(['Hooli Support'])
    const support = orgs.items[0]!
    expect((await api.getOrganization(support.id)).name).toBe('Hooli Support')
    const workspaces = await api.listWorkspaces(support.id, ALL)
    expect(workspaces.items.map((w) => w.name)).toEqual(['Help Desk'])
    expect((await api.getWorkspace(workspaces.items[0]!.id)).name).toBe('Help Desk')
    expect((await api.listMyWorkspaces(ALL)).items.map((w) => w.name)).toEqual(['Help Desk'])
  })

  it('refuses a plain member an organization or workspace they have left', async () => {
    const { api, world } = setup()
    setActiveTenant('t-hooli')
    const hooli = world.myTenants.find((t) => t.tenantId === 't-hooli')!
    const support = (await api.listOrganizations(ALL)).items[0]!
    const help = (await api.listWorkspaces(support.id, ALL)).items[0]!
    // leave both as a manager would remove the person, then see the member rules
    hooli.role = 'OWNER'
    for (const [unit, id] of [
      ['workspaces', help.id],
      ['organizations', support.id],
    ] as const) {
      const mine = (await api.listUnitMembers(unit, id, ALL)).items.find(
        (m) => m.userId === 'u-alex',
      )!
      await api.removeUnitMember(unit, id, mine.id)
    }
    hooli.role = 'MEMBER'
    await expect(api.getOrganization(support.id)).rejects.toEqual(
      refusal(403, 'You are not allowed to do this.'),
    )
    await expect(api.listWorkspaces(support.id, ALL)).rejects.toEqual(refusal(403))
    await expect(api.getWorkspace(help.id)).rejects.toEqual(refusal(403))
    expect((await api.listMyWorkspaces(ALL)).items).toEqual([])
    expect((await api.listOrganizations(ALL)).items).toEqual([])
  })

  it('answers 404 for unknown ids and 400 without a tenant', async () => {
    const { api } = setup()
    await expect(api.getOrganization('nope')).rejects.toEqual(refusal(404, 'No such organization'))
    await expect(api.getWorkspace('nope')).rejects.toEqual(refusal(404, 'No such workspace'))
    setActiveTenant(null)
    await expect(api.createOrganization('X', 'key-12345')).rejects.toEqual(refusal(400))
    setActiveTenant('t-unknown')
    await expect(api.createOrganization('X', 'key-12345')).rejects.toEqual(
      refusal(404, 'No such tenant'),
    )
  })

  it('pages the lists and has no organizations for a tenant without a seed', async () => {
    const { api, world } = setup()
    expect(await api.listOrganizations({ page: 1, size: 1 })).toMatchObject({
      page: 1,
      size: 1,
      total: 2,
      items: [expect.objectContaining({ name: 'Support EMEA' })],
    })
    world.myTenants.push({
      tenantId: 't-empty',
      tenantKey: 'empty',
      name: 'Empty',
      status: 'ACTIVE',
      role: 'OWNER',
    })
    setActiveTenant('t-empty')
    expect((await api.listOrganizations(ALL)).items).toEqual([])
  })
})

describe('creating and renaming', () => {
  it('creates an organization once per idempotency key', async () => {
    const { api } = setup()
    const created = await api.createOrganization('  Growth  ', 'key-12345')
    expect(created).toMatchObject({ name: 'Growth', status: 'ACTIVE' })
    expect((await api.listOrganizations(ALL)).items[0]?.id).toBe(created.id)
    expect((await api.createOrganization('Growth', 'key-12345')).id).toBe(created.id)
    expect((await api.listOrganizations(ALL)).total).toBe(3)
    await expect(api.createOrganization('Other', 'key-12345')).rejects.toEqual(
      refusal(422, /different request/),
    )
  })

  it('refuses a bad name, a bad key and a caller without the permission', async () => {
    const { api } = setup()
    await expect(api.createOrganization('   ', 'key-12345')).rejects.toEqual(
      refusal(400, 'A name is required'),
    )
    await expect(api.createOrganization('x'.repeat(201), 'key-12345')).rejects.toEqual(
      refusal(400, /at most 200/),
    )
    await expect(api.createOrganization('Fine', 'short')).rejects.toEqual(
      refusal(400, /Idempotency-Key/),
    )
    await expect(api.createOrganization('Fine', 'k'.repeat(129))).rejects.toEqual(refusal(400))
    setActiveTenant('t-hooli')
    await expect(api.createOrganization('Fine', 'key-12345')).rejects.toEqual(refusal(403))
  })

  it('renames an active organization only', async () => {
    const { api, orgNamed } = setup()
    const billing = await orgNamed('Billing')
    expect((await api.renameOrganization(billing.id, ' Finance ')).name).toBe('Finance')
    await expect(api.renameOrganization('nope', 'X')).rejects.toEqual(refusal(404))
    await expect(api.renameOrganization(billing.id, '')).rejects.toEqual(refusal(400))
    await api.setUnitStatus('organizations', billing.id, 'suspend')
    await expect(api.renameOrganization(billing.id, 'Again')).rejects.toEqual(
      refusal(409, 'It is not active'),
    )
    setActiveTenant('t-hooli')
    await expect(api.renameOrganization(billing.id, 'Nope')).rejects.toEqual(refusal(404))
  })

  it('creates a workspace in an active organization, once per key', async () => {
    const { api, orgNamed } = setup()
    const billing = await orgNamed('Billing')
    const created = await api.createWorkspace(billing.id, ' Refunds ', 'ws-key-123')
    expect(created).toMatchObject({ name: 'Refunds', organizationId: billing.id, status: 'ACTIVE' })
    expect((await api.createWorkspace(billing.id, 'Refunds', 'ws-key-123')).id).toBe(created.id)
    expect((await api.listWorkspaces(billing.id, ALL)).total).toBe(2)
    await expect(api.createWorkspace(billing.id, 'Other', 'ws-key-123')).rejects.toEqual(
      refusal(422),
    )
    await expect(api.createWorkspace('nope', 'X', 'ws-key-456')).rejects.toEqual(refusal(404))
    await expect(api.createWorkspace(billing.id, ' ', 'ws-key-456')).rejects.toEqual(refusal(400))
    await api.setUnitStatus('organizations', billing.id, 'suspend')
    await expect(api.createWorkspace(billing.id, 'Late', 'ws-key-789')).rejects.toEqual(
      refusal(409, 'It is not active'),
    )
  })

  it('refuses a workspace to a caller who cannot manage workspaces', async () => {
    const { api } = setup()
    setActiveTenant('t-hooli')
    const support = (await api.listOrganizations(ALL)).items[0]!
    await expect(api.createWorkspace(support.id, 'X', 'ws-key-123')).rejects.toEqual(refusal(403))
  })

  it('renames a workspace only while it and its organization are active', async () => {
    const { api, workspaceNamed } = setup()
    const tier1 = await workspaceNamed('Tier 1')
    expect((await api.renameWorkspace(tier1.id, ' First line ')).name).toBe('First line')
    await expect(api.renameWorkspace('nope', 'X')).rejects.toEqual(refusal(404))
    await expect(api.renameWorkspace(tier1.id, ' ')).rejects.toEqual(refusal(400))
    await api.setUnitStatus('workspaces', tier1.id, 'suspend')
    await expect(api.renameWorkspace(tier1.id, 'Again')).rejects.toEqual(refusal(409))
    await api.setUnitStatus('workspaces', tier1.id, 'activate')
    await api.setUnitStatus('organizations', tier1.organizationId, 'suspend')
    await expect(api.renameWorkspace(tier1.id, 'Again')).rejects.toEqual(refusal(409))
  })
})

describe('status changes', () => {
  it('suspends, reactivates and archives an organization, and repeating a change changes nothing', async () => {
    const { api, orgNamed } = setup()
    const billing = await orgNamed('Billing')
    expect((await api.setUnitStatus('organizations', billing.id, 'suspend')).status).toBe(
      'SUSPENDED',
    )
    expect((await api.setUnitStatus('organizations', billing.id, 'suspend')).status).toBe(
      'SUSPENDED',
    )
    expect((await api.setUnitStatus('organizations', billing.id, 'activate')).status).toBe('ACTIVE')
    expect((await api.setUnitStatus('organizations', billing.id, 'archive')).status).toBe(
      'ARCHIVED',
    )
    await expect(api.setUnitStatus('organizations', billing.id, 'activate')).rejects.toEqual(
      refusal(409, 'An ARCHIVED organization cannot become ACTIVE'),
    )
    await expect(api.setUnitStatus('organizations', 'nope', 'archive')).rejects.toEqual(
      refusal(404),
    )
  })

  it('words the refusal for a workspace, and holds back workspaces of an archived organization', async () => {
    const { api, orgNamed, workspaceNamed } = setup()
    const tier2 = await workspaceNamed('Tier 2')
    await api.setUnitStatus('workspaces', tier2.id, 'archive')
    await expect(api.setUnitStatus('workspaces', tier2.id, 'suspend')).rejects.toEqual(
      refusal(409, 'An ARCHIVED workspace cannot become SUSPENDED'),
    )
    const billing = await orgNamed('Billing')
    const disputes = await workspaceNamed('Disputes')
    await api.setUnitStatus('organizations', billing.id, 'archive')
    await expect(api.setUnitStatus('workspaces', disputes.id, 'activate')).rejects.toEqual(
      refusal(409, 'Its organization is archived'),
    )
    expect((await api.setUnitStatus('workspaces', disputes.id, 'archive')).status).toBe('ARCHIVED')
  })

  it('needs the permission to manage the unit', async () => {
    const { api } = setup()
    setActiveTenant('t-hooli')
    const support = (await api.listOrganizations(ALL)).items[0]!
    await expect(api.setUnitStatus('organizations', support.id, 'suspend')).rejects.toEqual(
      refusal(403),
    )
  })
})

describe('unit members', () => {
  it('lists the members of an organization and a workspace', async () => {
    const { api, orgNamed, workspaceNamed } = setup()
    const emea = await orgNamed('Support EMEA')
    const members = await api.listUnitMembers('organizations', emea.id, ALL)
    expect(members.items.map((m) => m.userId)).toEqual(['u-alex', 'u-olive', 'u-sam'])
    expect(members.items[0]).toEqual({
      id: expect.any(String),
      userId: 'u-alex',
      displayName: 'Alex Morgan',
      email: 'alex@brewflock.ai',
      role: 'ADMIN',
      status: 'ACTIVE',
      createdAt: expect.any(Number),
    })
    const tier1 = await workspaceNamed('Tier 1')
    expect((await api.listUnitMembers('workspaces', tier1.id, ALL)).total).toBe(2)
    await expect(api.listUnitMembers('workspaces', 'nope', ALL)).rejects.toEqual(refusal(404))
  })

  it('adds a tenant member to an organization and is idempotent for the same role', async () => {
    const { api, orgNamed } = setup()
    const billing = await orgNamed('Billing')
    const added = await api.addUnitMember('organizations', billing.id, {
      userId: 'u-sam',
      role: 'ADMIN',
    })
    expect(added).toMatchObject({ userId: 'u-sam', role: 'ADMIN', status: 'ACTIVE' })
    expect(
      await api.addUnitMember('organizations', billing.id, { userId: 'u-sam', role: 'ADMIN' }),
    ).toEqual(added)
    expect((await api.listUnitMembers('organizations', billing.id, ALL)).total).toBe(2)
    await expect(
      api.addUnitMember('organizations', billing.id, { userId: 'u-sam', role: 'MEMBER' }),
    ).rejects.toEqual(refusal(409, 'This user is already a member'))
  })

  it('refuses an unknown role, someone outside the tenant and someone outside the organization', async () => {
    const { api, orgNamed, workspaceNamed } = setup()
    const billing = await orgNamed('Billing')
    await expect(
      api.addUnitMember('organizations', billing.id, { userId: 'u-sam', role: 'OWNER' as 'ADMIN' }),
    ).rejects.toEqual(refusal(400, 'The role must be ADMIN or MEMBER'))
    await expect(
      api.addUnitMember('organizations', billing.id, { userId: 'u-omar', role: 'MEMBER' }),
    ).rejects.toEqual(refusal(422, /active member of the tenant/))
    const tier1 = await workspaceNamed('Tier 1')
    await expect(
      api.addUnitMember('workspaces', tier1.id, { userId: 'u-priya', role: 'MEMBER' }),
    ).rejects.toEqual(refusal(422, /active member of its organization/))
    await expect(
      api.addUnitMember('workspaces', 'nope', { userId: 'u-sam', role: 'MEMBER' }),
    ).rejects.toEqual(refusal(404))
  })

  it('adds a workspace member who is in its organization', async () => {
    const { api, workspaceNamed } = setup()
    const tier2 = await workspaceNamed('Tier 2')
    const added = await api.addUnitMember('workspaces', tier2.id, {
      userId: 'u-sam',
      role: 'MEMBER',
    })
    expect(added).toMatchObject({ userId: 'u-sam', role: 'MEMBER' })
  })

  it('refuses to add to a unit that is not active', async () => {
    const { api, orgNamed, workspaceNamed } = setup()
    const billing = await orgNamed('Billing')
    await api.setUnitStatus('organizations', billing.id, 'suspend')
    await expect(
      api.addUnitMember('organizations', billing.id, { userId: 'u-sam', role: 'MEMBER' }),
    ).rejects.toEqual(refusal(409, 'It is not active'))
    const disputes = await workspaceNamed('Disputes')
    await expect(
      api.addUnitMember('workspaces', disputes.id, { userId: 'u-sam', role: 'MEMBER' }),
    ).rejects.toEqual(refusal(409, 'It is not active'))
    const tier2 = await workspaceNamed('Tier 2')
    await api.setUnitStatus('workspaces', tier2.id, 'suspend')
    await expect(
      api.addUnitMember('workspaces', tier2.id, { userId: 'u-sam', role: 'MEMBER' }),
    ).rejects.toEqual(refusal(409, 'It is not active'))
  })

  it('changes a role, and refuses an unknown membership, role or inactive membership', async () => {
    const { api, orgNamed } = setup()
    const emea = await orgNamed('Support EMEA')
    const sam = (await api.listUnitMembers('organizations', emea.id, ALL)).items.find(
      (m) => m.userId === 'u-sam',
    )!
    expect((await api.changeUnitMemberRole('organizations', emea.id, sam.id, 'ADMIN')).role).toBe(
      'ADMIN',
    )
    await expect(
      api.changeUnitMemberRole('organizations', emea.id, sam.id, 'x' as 'ADMIN'),
    ).rejects.toEqual(refusal(400))
    await expect(
      api.changeUnitMemberRole('organizations', emea.id, 'nope', 'ADMIN'),
    ).rejects.toEqual(refusal(404, 'No such membership'))
    await api.removeUnitMember('organizations', emea.id, sam.id)
    await expect(
      api.changeUnitMemberRole('organizations', emea.id, sam.id, 'MEMBER'),
    ).rejects.toEqual(refusal(409, 'The membership is not active'))
    await api.setUnitStatus('organizations', emea.id, 'suspend')
    await expect(
      api.changeUnitMemberRole('organizations', emea.id, sam.id, 'MEMBER'),
    ).rejects.toEqual(refusal(409, 'It is not active'))
  })

  it('removes a member, re-adding revives the same membership, and leaving an organization leaves its workspaces', async () => {
    const { api, orgNamed, workspaceNamed } = setup()
    const emea = await orgNamed('Support EMEA')
    const tier1 = await workspaceNamed('Tier 1')
    const sam = (await api.listUnitMembers('organizations', emea.id, ALL)).items.find(
      (m) => m.userId === 'u-sam',
    )!
    const removed = await api.removeUnitMember('organizations', emea.id, sam.id)
    expect(removed.status).toBe('REVOKED')
    expect((await api.removeUnitMember('organizations', emea.id, sam.id)).status).toBe('REVOKED')
    const inWorkspace = (await api.listUnitMembers('workspaces', tier1.id, ALL)).items
    expect(inWorkspace.find((m) => m.userId === 'u-sam')?.status).toBe('REVOKED')
    expect(inWorkspace.find((m) => m.userId === 'u-alex')?.status).toBe('ACTIVE')

    const back = await api.addUnitMember('organizations', emea.id, {
      userId: 'u-sam',
      role: 'ADMIN',
    })
    expect(back).toMatchObject({ id: sam.id, role: 'ADMIN', status: 'ACTIVE' })
    await expect(api.removeUnitMember('organizations', emea.id, 'nope')).rejects.toEqual(
      refusal(404),
    )
  })

  it('removes a workspace member without touching the organization', async () => {
    const { api, orgNamed, workspaceNamed } = setup()
    const emea = await orgNamed('Support EMEA')
    const tier1 = await workspaceNamed('Tier 1')
    const sam = (await api.listUnitMembers('workspaces', tier1.id, ALL)).items.find(
      (m) => m.userId === 'u-sam',
    )!
    await api.removeUnitMember('workspaces', tier1.id, sam.id)
    const stillThere = (await api.listUnitMembers('organizations', emea.id, ALL)).items.find(
      (m) => m.userId === 'u-sam',
    )
    expect(stillThere?.status).toBe('ACTIVE')
  })

  it('shows a member row for someone the directory does not know with no name or e-mail', async () => {
    const { api, orgNamed, world } = setup()
    const billing = await orgNamed('Billing')
    world.roster().push({
      id: 'm-ghost',
      userId: 'u-ghost',
      displayName: null,
      email: null,
      role: 'MEMBER',
      status: 'ACTIVE',
      createdAt: 0,
    })
    const row = await api.addUnitMember('organizations', billing.id, {
      userId: 'u-ghost',
      role: 'MEMBER',
    })
    expect(row).toMatchObject({ displayName: null, email: null })
  })

  it('lists the active people of the tenant to add, for those who can manage members', async () => {
    const { api, world } = setup()
    world.roster()[1]!.status = 'REVOKED'
    const people = await api.listPeopleToAdd({ page: 0, size: 2 })
    expect(people.total).toBe(3)
    expect(people.items.map((p) => p.userId)).toEqual(['u-alex', 'u-sam'])
    setActiveTenant('t-hooli')
    await expect(api.listPeopleToAdd(ALL)).rejects.toEqual(refusal(403))
  })
})
