import { ApiError } from '../errors'
import { getActiveTenant } from '../context'
import { roleCan, type Permission } from '../permissions'
import type { MyTenant, TenantMember, UserHit } from '../types'
import tenantsJson from './data/tenants.json'

export interface MockEnv {
  startedAt: number
  now: () => number
  reply: <T>(value: T) => Promise<T>
  nextId: (prefix: string) => string
}

/**
 * What the mock areas share: who the signed-in person is, the tenants they belong to with their roles, a directory
 * of people, and per-tenant state. An area keeps its data with `scoped`, so switching tenant shows that tenant's
 * data, and refuses with `require` as the server does (403) when the role lacks the permission.
 */
export function createWorld(env: MockEnv) {
  const myTenants: MyTenant[] = [
    {
      tenantId: 't-acme',
      tenantKey: 'acme-support',
      name: 'Acme Support',
      status: 'ACTIVE',
      role: 'OWNER',
    },
    {
      tenantId: 't-globex',
      tenantKey: 'globex',
      name: 'Globex Corporation',
      status: 'ACTIVE',
      role: 'ADMIN',
    },
    { tenantId: 't-hooli', tenantKey: 'hooli', name: 'Hooli', status: 'ACTIVE', role: 'MEMBER' },
  ]
  const me: UserHit = { id: 'u-alex', displayName: 'Alex Morgan', email: 'alex@brewflock.ai' }
  /** Everyone who has signed in before, so anyone here can be added to a team. */
  const users: UserHit[] = [me, ...structuredClone(tenantsJson.users)]
  const state = new Map<string, unknown>()
  const ROSTERS: Record<string, Array<[string, TenantMember['role']]>> = {
    't-acme': [
      ['u-alex', 'OWNER'],
      ['u-olive', 'ADMIN'],
      ['u-sam', 'MEMBER'],
      ['u-priya', 'MEMBER'],
    ],
    't-globex': [
      ['u-omar', 'OWNER'],
      ['u-alex', 'ADMIN'],
      ['u-sam', 'MEMBER'],
    ],
    't-hooli': [
      ['u-olive', 'OWNER'],
      ['u-alex', 'MEMBER'],
    ],
  }

  function tenantId(): string {
    const id = getActiveTenant()
    if (!id) throw new ApiError(400, 'No tenant is selected')
    return id
  }
  function tenant(): MyTenant {
    const found = myTenants.find((t) => t.tenantId === tenantId())
    if (!found) throw new ApiError(404, 'No such tenant')
    return found
  }

  return {
    me,
    myTenants,
    users,
    tenantId,
    /** The selected tenant, as the person sees it in their list. */
    tenant,
    /** State of one area for the selected tenant; created by `init` on first use. */
    scoped<T>(area: string, init: (tenantId: string) => T): T {
      const key = `${area}:${tenantId()}`
      if (!state.has(key)) state.set(key, init(tenantId()))
      return state.get(key) as T
    },
    /**
     * The members of the selected tenant, shared by the areas: the team screen changes it and the organization
     * screens pick from it. One entry per person; a removed member stays with status REVOKED.
     */
    roster(): TenantMember[] {
      return this.scoped('roster', (id) =>
        (ROSTERS[id] ?? []).map(([userId, role], i) => {
          const p = users.find((u) => u.id === userId)!
          return {
            id: env.nextId('membership'),
            userId,
            displayName: p.displayName,
            email: p.email,
            role,
            status: 'ACTIVE' as const,
            createdAt: env.startedAt - (10 - i) * 86_400_000,
          }
        }),
      )
    },
    /** Refuses as the server does when the person's role in the selected tenant lacks the permission. */
    require(permission: Permission) {
      if (!roleCan(tenant().role, permission))
        throw new ApiError(403, 'You are not allowed to do this.')
    },
  }
}

export type MockWorld = ReturnType<typeof createWorld>
