import { ApiError } from '../errors'
import type {
  Api,
  AuditEntry,
  Page,
  PageRequest,
  Tenant,
  TenantMember,
  TenantSummary,
  UserHit,
} from '../types'
import tenantsJson from './data/tenants.json'

type Stored = (typeof tenantsJson.tenants)[number]

/** The tenant registry on the mock: in memory, newest first, the same refusals the server gives. */
export function createMockTenants(env: {
  startedAt: number
  now: () => number
  reply: <T>(value: T) => Promise<T>
  nextId: (prefix: string) => string
}): Pick<
  Api,
  | 'listTenants'
  | 'getTenant'
  | 'createTenant'
  | 'renameTenant'
  | 'suspendTenant'
  | 'activateTenant'
  | 'listTenantMembers'
  | 'listTenantAudit'
  | 'searchUsers'
> {
  const users: UserHit[] = structuredClone(tenantsJson.users)
  const tenants: Tenant[] = tenantsJson.tenants.map((t: Stored) => {
    const createdAt = env.startedAt - t.minutesAgo * 60_000
    return {
      id: t.id,
      tenantKey: t.tenantKey,
      name: t.name,
      status: t.status as Tenant['status'],
      createdAt,
      updatedAt: createdAt,
    }
  })
  const plans = new Map<string, string | null>(
    tenantsJson.tenants.map((t: Stored) => [t.id, t.plan]),
  )
  const members = new Map<string, TenantMember[]>()
  const audit = new Map<string, AuditEntry[]>()
  const keys = new Map<string, { request: string; tenantId: string }>()

  function record(
    tenantId: string,
    action: string,
    resourceType = 'tenant',
    resourceId: string | null = tenantId,
  ) {
    const list = audit.get(tenantId) ?? []
    list.unshift({
      id: env.nextId('audit'),
      actorUserId: 'u-admin',
      action,
      resourceType,
      resourceId,
      createdAt: env.now(),
    })
    audit.set(tenantId, list)
  }
  function addOwner(tenantId: string, userId: string, at: number) {
    const user = users.find((u) => u.id === userId)
    members.set(tenantId, [
      {
        id: env.nextId('membership'),
        userId,
        displayName: user?.displayName ?? null,
        email: user?.email ?? null,
        role: 'OWNER',
        status: 'ACTIVE',
        createdAt: at,
      },
    ])
  }
  for (const t of tenantsJson.tenants as Stored[]) {
    const tenant = tenants.find((x) => x.id === t.id)
    if (!tenant) continue
    addOwner(t.id, t.owner, tenant.createdAt)
    record(t.id, 'tenant.created')
    record(t.id, 'tenant.activated')
    if (t.status === 'SUSPENDED') record(t.id, 'tenant.suspended')
  }

  const find = (id: string): Tenant => {
    const tenant = tenants.find((t) => t.id === id)
    if (!tenant) throw new ApiError(404, 'No such tenant')
    return tenant
  }
  const slice = <T>(all: T[], { page, size }: PageRequest): Page<T> => ({
    items: all.slice(page * size, page * size + size),
    page,
    size,
    total: all.length,
  })
  const change = (id: string, status: Tenant['status'], action: string) => {
    const tenant = find(id)
    if (tenant.status !== status) {
      tenant.status = status
      tenant.updatedAt = env.now()
      record(id, action)
    }
    return env.reply(tenant)
  }

  return {
    listTenants: ({ q, status, page, size }) => {
      const needle = q?.trim().toLowerCase()
      const rows: TenantSummary[] = [...tenants]
        .sort((a, b) => b.createdAt - a.createdAt)
        .filter(
          (t) =>
            (!status || t.status === status) &&
            (!needle || `${t.name} ${t.tenantKey}`.toLowerCase().includes(needle)),
        )
        .map((t) => ({
          id: t.id,
          tenantKey: t.tenantKey,
          name: t.name,
          status: t.status,
          createdAt: t.createdAt,
          activeMembers: (members.get(t.id) ?? []).filter((m) => m.status === 'ACTIVE').length,
          plan: plans.get(t.id) ?? null,
        }))
      return env.reply(slice(rows, { page, size }))
    },
    getTenant: async (id) => env.reply(find(id)),
    createTenant: async (input, key) => {
      const request = JSON.stringify(input)
      const earlier = keys.get(key)
      if (earlier) {
        if (earlier.request !== request)
          throw new ApiError(422, 'This Idempotency-Key was used for a different request')
        return env.reply(find(earlier.tenantId))
      }
      if (tenants.some((t) => t.tenantKey === input.tenantKey))
        throw new ApiError(409, 'The tenant key is taken')
      if (!users.some((u) => u.id === input.ownerUserId))
        throw new ApiError(422, 'The owner must be an active platform user')
      const now = env.now()
      const tenant: Tenant = {
        id: env.nextId('tenant'),
        tenantKey: input.tenantKey,
        name: input.name,
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
      }
      tenants.push(tenant)
      plans.set(tenant.id, null)
      addOwner(tenant.id, input.ownerUserId, now)
      record(tenant.id, 'tenant.created')
      record(tenant.id, 'tenant.activated')
      keys.set(key, { request, tenantId: tenant.id })
      return env.reply(tenant)
    },
    renameTenant: async (id, name) => {
      const tenant = find(id)
      if (tenant.status !== 'ACTIVE')
        throw new ApiError(409, 'Only an active tenant can be renamed')
      tenant.name = name
      tenant.updatedAt = env.now()
      record(id, 'tenant.updated')
      return env.reply(tenant)
    },
    suspendTenant: async (id) => change(id, 'SUSPENDED', 'tenant.suspended'),
    activateTenant: async (id) => change(id, 'ACTIVE', 'tenant.activated'),
    listTenantMembers: async (id, request) => {
      find(id)
      return env.reply(slice(members.get(id) ?? [], request))
    },
    listTenantAudit: async (id, request) => {
      find(id)
      return env.reply(slice(audit.get(id) ?? [], request))
    },
    searchUsers: (text) => {
      const needle = text.trim().toLowerCase()
      return env.reply(
        needle.length < 2
          ? []
          : users.filter((u) => (u.email ?? '').toLowerCase().startsWith(needle)),
      )
    },
  }
}
