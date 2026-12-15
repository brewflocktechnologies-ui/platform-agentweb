import { ApiError } from '../errors'
import { roleCan, type Permission } from '../permissions'
import type { Page, PageRequest } from '../types'
import type { MockEnv, MockWorld } from '../mock/world'
import type {
  Organization,
  OrgsApi,
  UnitAction,
  UnitKind,
  UnitMember,
  UnitRole,
  UnitStatus,
  Workspace,
} from './orgs'

interface Row extends UnitMember {
  unit: UnitKind
  unitId: string
}
interface State {
  orgs: Organization[]
  workspaces: Workspace[]
  members: Row[]
  keys: Map<string, { request: string; id: string }>
}

// Per tenant: organizations with their workspaces and the people in each, as [user, role] pairs.
type Seed = Array<{
  name: string
  members: Array<[string, UnitRole]>
  workspaces: Array<{ name: string; members: Array<[string, UnitRole]> }>
}>
const SEEDS: Record<string, Seed> = {
  't-acme': [
    {
      name: 'Support EMEA',
      members: [
        ['u-alex', 'ADMIN'],
        ['u-olive', 'ADMIN'],
        ['u-sam', 'MEMBER'],
      ],
      workspaces: [
        {
          name: 'Tier 1',
          members: [
            ['u-alex', 'ADMIN'],
            ['u-sam', 'MEMBER'],
          ],
        },
        { name: 'Tier 2', members: [['u-olive', 'ADMIN']] },
      ],
    },
    {
      name: 'Billing',
      members: [['u-priya', 'MEMBER']],
      workspaces: [{ name: 'Disputes', members: [['u-priya', 'MEMBER']] }],
    },
  ],
  't-globex': [
    {
      name: 'Globex Operations',
      members: [
        ['u-omar', 'ADMIN'],
        ['u-alex', 'ADMIN'],
      ],
      workspaces: [{ name: 'Field Support', members: [['u-alex', 'ADMIN']] }],
    },
  ],
  't-hooli': [
    {
      name: 'Hooli Support',
      members: [
        ['u-olive', 'ADMIN'],
        ['u-alex', 'MEMBER'],
      ],
      workspaces: [
        {
          name: 'Help Desk',
          members: [
            ['u-olive', 'ADMIN'],
            ['u-alex', 'MEMBER'],
          ],
        },
      ],
    },
    {
      name: 'Hooli Legal',
      members: [['u-olive', 'ADMIN']],
      workspaces: [{ name: 'Contracts', members: [['u-olive', 'ADMIN']] }],
    },
  ],
}

const NEXT: Record<UnitAction, UnitStatus> = {
  suspend: 'SUSPENDED',
  activate: 'ACTIVE',
  archive: 'ARCHIVED',
}
const CAN_BECOME: Record<UnitStatus, UnitStatus[]> = {
  ACTIVE: ['SUSPENDED', 'ARCHIVED'],
  SUSPENDED: ['ACTIVE', 'ARCHIVED'],
  ARCHIVED: [],
}

/** The orgs part of the mock, answering for the selected tenant (`world.scoped`) with the server's rules. */
export function createOrgsMock(env: MockEnv, world: MockWorld): OrgsApi {
  const refuse = (status: number, message: string): never => {
    throw new ApiError(status, message)
  }
  const slice = <T>(all: T[], { page, size }: PageRequest): Page<T> => ({
    items: all.slice(page * size, page * size + size),
    page,
    size,
    total: all.length,
  })

  function memberRow(
    unit: UnitKind,
    unitId: string,
    userId: string,
    role: UnitRole,
    at: number,
  ): Row {
    const person = world.users.find((u) => u.id === userId)
    return {
      id: env.nextId('unit-membership'),
      unit,
      unitId,
      userId,
      displayName: person?.displayName ?? null,
      email: person?.email ?? null,
      role,
      status: 'ACTIVE',
      createdAt: at,
    }
  }

  const state = (): State =>
    world.scoped('orgs', (tenantId) => {
      const s: State = { orgs: [], workspaces: [], members: [], keys: new Map() }
      const at = env.startedAt - 5 * 86_400_000
      for (const o of SEEDS[tenantId] ?? []) {
        const org: Organization = {
          id: env.nextId('org'),
          name: o.name,
          status: 'ACTIVE',
          createdAt: at,
        }
        s.orgs.unshift(org)
        for (const [user, role] of o.members)
          s.members.push(memberRow('organizations', org.id, user, role, at))
        for (const w of o.workspaces) {
          const ws: Workspace = {
            id: env.nextId('workspace'),
            organizationId: org.id,
            name: w.name,
            status: 'ACTIVE',
            createdAt: at,
          }
          s.workspaces.unshift(ws)
          for (const [user, role] of w.members)
            s.members.push(memberRow('workspaces', ws.id, user, role, at))
        }
      }
      return s
    })

  const can = (permission: Permission) => roleCan(world.tenant().role, permission)
  const belongs = (s: State, unit: UnitKind, unitId: string) =>
    s.members.some(
      (m) =>
        m.unit === unit && m.unitId === unitId && m.userId === world.me.id && m.status === 'ACTIVE',
    )
  const manage = (unit: UnitKind): Permission =>
    unit === 'organizations' ? 'organization.manage' : 'workspace.manage'

  function org(s: State, id: string): Organization {
    return s.orgs.find((o) => o.id === id) ?? refuse(404, 'No such organization')
  }
  function ws(s: State, id: string): Workspace {
    return s.workspaces.find((w) => w.id === id) ?? refuse(404, 'No such workspace')
  }
  /** Reading needs the tenant-wide permission or a membership of its own. */
  function readableOrg(s: State, id: string) {
    const found = org(s, id)
    if (!can('organization.manage') && !belongs(s, 'organizations', id))
      refuse(403, 'You are not allowed to do this.')
    return found
  }
  function readableWorkspace(s: State, id: string) {
    const found = ws(s, id)
    if (!can('workspace.manage') && !belongs(s, 'workspaces', id))
      refuse(403, 'You are not allowed to do this.')
    return found
  }
  const unitOf = (s: State, unit: UnitKind, id: string) =>
    unit === 'organizations' ? org(s, id) : ws(s, id)
  const requireActive = (unit: Organization) => {
    if (unit.status !== 'ACTIVE') refuse(409, 'It is not active')
  }
  /** The unit and, for a workspace, its organization must be active. */
  function requireOpen(s: State, unit: UnitKind, id: string) {
    if (unit === 'organizations') return requireActive(org(s, id))
    const w = ws(s, id)
    requireActive(w)
    requireActive(org(s, w.organizationId))
  }

  /** A key claims one request; the same key with another request is refused. */
  function claim(s: State, key: string, request: string, create: () => Organization) {
    if (key.length < 8 || key.length > 128)
      refuse(400, 'The Idempotency-Key must be 8 to 128 characters')
    const earlier = s.keys.get(key)
    if (earlier) {
      if (earlier.request !== request)
        refuse(422, 'This Idempotency-Key was used for a different request')
      return { id: earlier.id, created: false }
    }
    const made = create()
    s.keys.set(key, { request, id: made.id })
    return { id: made.id, created: true }
  }
  function validName(name: string): string {
    const trimmed = name.trim()
    if (!trimmed) refuse(400, 'A name is required')
    if (trimmed.length > 200) refuse(400, 'The name is at most 200 characters')
    return trimmed
  }

  function move(unit: Organization, action: UnitAction): Organization {
    const next = NEXT[action]
    if (unit.status === next) return unit
    if (!CAN_BECOME[unit.status].includes(next))
      refuse(
        409,
        `An ${unit.status} ${'organizationId' in unit ? 'workspace' : 'organization'} cannot become ${next}`,
      )
    unit.status = next
    return unit
  }

  function member(s: State, unit: UnitKind, id: string, membershipId: string): Row {
    return (
      s.members.find((m) => m.unit === unit && m.unitId === id && m.id === membershipId) ??
      refuse(404, 'No such membership')
    )
  }
  const plain = (row: Row): UnitMember => ({
    id: row.id,
    userId: row.userId,
    displayName: row.displayName,
    email: row.email,
    role: row.role,
    status: row.status,
    createdAt: row.createdAt,
  })
  /** Revoking an organization member also revokes their workspace memberships in it. */
  function revokeBelow(s: State, organizationId: string, userId: string) {
    const ids = new Set(
      s.workspaces.filter((w) => w.organizationId === organizationId).map((w) => w.id),
    )
    for (const m of s.members)
      if (m.unit === 'workspaces' && ids.has(m.unitId) && m.userId === userId) m.status = 'REVOKED'
  }
  function requireRole(role: string): UnitRole {
    return role === 'ADMIN' || role === 'MEMBER'
      ? role
      : refuse(400, 'The role must be ADMIN or MEMBER')
  }

  return {
    listOrganizations: async (request) => {
      const s = state()
      const rows = s.orgs.filter(
        (o) => can('organization.manage') || belongs(s, 'organizations', o.id),
      )
      return env.reply(slice(rows, request))
    },
    createOrganization: async (name, idempotencyKey) => {
      const s = state()
      world.require('organization.manage')
      const clean = validName(name)
      const claimed = claim(s, idempotencyKey, `organization\n${clean}`, () => {
        const created: Organization = {
          id: env.nextId('org'),
          name: clean,
          status: 'ACTIVE',
          createdAt: env.now(),
        }
        s.orgs.unshift(created)
        return created
      })
      return env.reply(org(s, claimed.id))
    },
    getOrganization: async (id) => env.reply(readableOrg(state(), id)),
    renameOrganization: async (id, name) => {
      const s = state()
      const found = org(s, id)
      world.require('organization.manage')
      const clean = validName(name)
      requireActive(found)
      found.name = clean
      return env.reply(found)
    },
    listWorkspaces: async (organizationId, request) => {
      const s = state()
      readableOrg(s, organizationId)
      const rows = s.workspaces.filter(
        (w) =>
          w.organizationId === organizationId &&
          (can('workspace.manage') || belongs(s, 'workspaces', w.id)),
      )
      return env.reply(slice(rows, request))
    },
    createWorkspace: async (organizationId, name, idempotencyKey) => {
      const s = state()
      const parent = org(s, organizationId)
      world.require('workspace.manage')
      const clean = validName(name)
      const claimed = claim(s, idempotencyKey, `workspace\n${organizationId}\n${clean}`, () => {
        requireActive(parent)
        const created: Workspace = {
          id: env.nextId('workspace'),
          organizationId,
          name: clean,
          status: 'ACTIVE',
          createdAt: env.now(),
        }
        s.workspaces.unshift(created)
        return created
      })
      return env.reply(ws(s, claimed.id))
    },
    getWorkspace: async (id) => env.reply(readableWorkspace(state(), id)),
    renameWorkspace: async (id, name) => {
      const s = state()
      const found = ws(s, id)
      world.require('workspace.manage')
      const clean = validName(name)
      requireActive(found)
      requireActive(org(s, found.organizationId))
      found.name = clean
      return env.reply(found)
    },
    listMyWorkspaces: async (request) => {
      const s = state()
      return env.reply(
        slice(
          s.workspaces.filter((w) => belongs(s, 'workspaces', w.id)),
          request,
        ),
      )
    },
    setUnitStatus: async (unit, id, action) => {
      const s = state()
      const found = unitOf(s, unit, id)
      world.require(manage(unit))
      if (unit === 'workspaces' && action !== 'archive') {
        if (org(s, ws(s, id).organizationId).status === 'ARCHIVED')
          refuse(409, 'Its organization is archived')
      }
      return env.reply(move(found, action))
    },
    listUnitMembers: async (unit, id, request) => {
      const s = state()
      unitOf(s, unit, id)
      world.require(manage(unit))
      return env.reply(
        slice(s.members.filter((m) => m.unit === unit && m.unitId === id).map(plain), request),
      )
    },
    addUnitMember: async (unit, id, { userId, role }) => {
      const s = state()
      unitOf(s, unit, id)
      world.require(manage(unit))
      requireRole(role)
      const existing = s.members.find(
        (m) => m.unit === unit && m.unitId === id && m.userId === userId,
      )
      if (existing?.status === 'ACTIVE') {
        if (existing.role !== role) refuse(409, 'This user is already a member')
        return env.reply(plain(existing))
      }
      requireOpen(s, unit, id)
      const inTenant = world.roster().some((m) => m.userId === userId && m.status === 'ACTIVE')
      const inOrg =
        unit === 'organizations' ||
        s.members.some(
          (m) =>
            m.unit === 'organizations' &&
            m.unitId === ws(s, id).organizationId &&
            m.userId === userId &&
            m.status === 'ACTIVE',
        )
      if (!inTenant || !inOrg)
        refuse(
          422,
          unit === 'organizations'
            ? 'A member of an organization must be an active member of the tenant'
            : 'A member of a workspace must be an active member of its organization',
        )
      if (existing) {
        existing.role = role
        existing.status = 'ACTIVE'
        return env.reply(plain(existing))
      }
      const row = memberRow(unit, id, userId, role, env.now())
      s.members.push(row)
      return env.reply(plain(row))
    },
    changeUnitMemberRole: async (unit, id, membershipId, role) => {
      const s = state()
      unitOf(s, unit, id)
      world.require(manage(unit))
      requireRole(role)
      const row = member(s, unit, id, membershipId)
      requireOpen(s, unit, id)
      if (row.status !== 'ACTIVE') refuse(409, 'The membership is not active')
      row.role = role
      return env.reply(plain(row))
    },
    removeUnitMember: async (unit, id, membershipId) => {
      const s = state()
      unitOf(s, unit, id)
      world.require(manage(unit))
      const row = member(s, unit, id, membershipId)
      if (row.status === 'ACTIVE') {
        row.status = 'REVOKED'
        if (unit === 'organizations') revokeBelow(s, id, row.userId)
      }
      return env.reply(plain(row))
    },
    listPeopleToAdd: async (request) => {
      world.require('member.manage')
      return env.reply(
        slice(
          world.roster().filter((m) => m.status === 'ACTIVE'),
          request,
        ),
      )
    },
  }
}
