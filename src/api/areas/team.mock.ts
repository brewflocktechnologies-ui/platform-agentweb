import { ApiError } from '../errors'
import { roleCan } from '../permissions'
import type { Page, PageRequest, TenantMember, TenantRole } from '../types'
import type { MockEnv, MockWorld } from '../mock/world'
import type { TeamApi } from './team'

const DAY = 86_400_000
const slice = <T>(all: T[], { page, size }: PageRequest): Page<T> => ({
  items: all.slice(page * size, page * size + size),
  page,
  size,
  total: all.length,
})

/** The team part of the mock, answering for the selected tenant (`world.scoped`) with the server's rules. */
export function createTeamMock(env: MockEnv, world: MockWorld): TeamApi {
  /** When the selected tenant was created and last changed; its name and status are in `world.myTenants`. */
  const times = () =>
    world.scoped('team', () => ({ createdAt: env.startedAt - 30 * DAY, updatedAt: env.startedAt }))
  const tenantNow = () => {
    const t = world.tenant()
    return { id: t.tenantId, tenantKey: t.tenantKey, name: t.name, status: t.status, ...times() }
  }
  const find = (id: string): TenantMember => {
    const found = world.roster().find((m) => m.id === id)
    if (!found) throw new ApiError(404, 'No such membership in this tenant')
    return found
  }
  /** Only a tenant.manage holder (an owner) may touch an owner's seat, as the server decides. */
  const needOwnerRights = (role: TenantRole) => {
    if (role === 'OWNER' && !roleCan(world.tenant().role, 'tenant.manage'))
      throw new ApiError(403, 'You are not allowed to do this.')
  }
  const isLastOwner = (member: TenantMember) =>
    member.role === 'OWNER' &&
    world.roster().filter((m) => m.role === 'OWNER' && m.status === 'ACTIVE').length === 1

  return {
    getMyTenant: async () => {
      world.require('tenant.read')
      return env.reply(tenantNow())
    },
    renameMyTenant: async (name) => {
      world.require('tenant.manage')
      const tenant = world.tenant()
      if (tenant.status !== 'ACTIVE')
        throw new ApiError(409, 'Only an active tenant can be renamed')
      tenant.name = name
      times().updatedAt = env.now()
      return env.reply(tenantNow())
    },
    listTeam: async (request) => {
      world.require('member.manage')
      return env.reply(
        slice(
          [...world.roster()].sort((a, b) => b.createdAt - a.createdAt),
          request,
        ),
      )
    },
    lookupUser: async (email) => {
      world.require('member.manage')
      const wanted = email.trim().toLowerCase()
      const hit = wanted && world.users.find((u) => u.email?.toLowerCase() === wanted)
      return env.reply(hit ? { ...hit } : null)
    },
    addMember: async ({ userId, role }) => {
      world.require('member.manage')
      needOwnerRights(role)
      if (!world.users.some((u) => u.id === userId))
        throw new ApiError(422, 'No active user has this id')
      const roster = world.roster()
      const existing = roster.find((m) => m.userId === userId)
      if (existing && existing.status === 'ACTIVE') {
        if (existing.role !== role)
          throw new ApiError(409, `Already a member, as ${existing.role.toLowerCase()}`)
        return env.reply(existing)
      }
      if (existing) {
        Object.assign(existing, { status: 'ACTIVE', role, createdAt: env.now() })
        return env.reply(existing)
      }
      const person = world.users.find((u) => u.id === userId)!
      const member: TenantMember = {
        id: env.nextId('membership'),
        userId,
        displayName: person.displayName,
        email: person.email,
        role,
        status: 'ACTIVE',
        createdAt: env.now(),
      }
      roster.push(member)
      return env.reply(member)
    },
    changeMemberRole: async (id, role) => {
      world.require('member.manage')
      const member = find(id)
      needOwnerRights(role)
      needOwnerRights(member.role)
      if (member.status !== 'ACTIVE')
        throw new ApiError(409, 'Only an active member can change role')
      if (member.role !== role && isLastOwner(member))
        throw new ApiError(409, 'A tenant needs at least one owner')
      member.role = role
      return env.reply(member)
    },
    removeMember: async (id) => {
      world.require('member.manage')
      const member = find(id)
      if (member.status === 'REVOKED') return env.reply(member)
      needOwnerRights(member.role)
      if (isLastOwner(member)) throw new ApiError(409, 'A tenant needs at least one owner')
      member.status = 'REVOKED'
      return env.reply(member)
    },
  }
}
