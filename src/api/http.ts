import { createChatSetupHttp, type ChatSetupApi } from './areas/chatSetup'
import { createChatSuperviseHttp, type ChatSuperviseApi } from './areas/chatSupervise'
import { createChatWorkHttp, type ChatWorkApi } from './areas/chatWork'
import { createOrgsHttp } from './areas/orgs'
import { createWorkspaceContextHttp, type WorkspaceContextApi } from './areas/workspaceContext'
import { createPlanHttp } from './areas/plan'
import { createTeamHttp } from './areas/team'
import { at, createHttpCore, pageOf, type HttpOptions } from './httpCore'
import type {
  Api,
  AuditEntry,
  MyTenant,
  Page,
  Tenant,
  TenantMember,
  TenantQuery,
  TenantSummary,
  UserHit,
} from './types'

export type { HttpOptions } from './httpCore'

interface RawTenant {
  id: string
  tenantKey: string
  name: string
  status: Tenant['status']
  createdAt: string
  updatedAt: string
}

export const tenantOf = (t: RawTenant): Tenant => ({
  ...t,
  createdAt: at(t.createdAt),
  updatedAt: at(t.updatedAt),
})

/**
 * The calls platform-core has an endpoint for (its contract is docs/openapi.yaml in that repository). The browser
 * holds no token: the HttpOnly session cookie goes with each call, the BFF adds the bearer token, and writes carry
 * the CSRF header. Whatever this does not cover stays on the mock.
 */
type Registry = Pick<
  Api,
  | 'listMyTenants'
  | 'listTenants'
  | 'getTenant'
  | 'createTenant'
  | 'renameTenant'
  | 'suspendTenant'
  | 'activateTenant'
  | 'listTenantMembers'
  | 'listTenantAudit'
  | 'searchUsers'
>

export function createHttpApi(
  options: HttpOptions,
): Registry & ChatSetupApi & ChatWorkApi & ChatSuperviseApi & WorkspaceContextApi & Partial<Api> {
  const core = createHttpCore(options)
  const { call, query, paging } = core
  const tenantPath = (id: string) => `/v1/tenants/${encodeURIComponent(id)}`

  return {
    ...createTeamHttp(core),
    ...createOrgsHttp(core),
    ...createPlanHttp(core),
    ...createWorkspaceContextHttp(core),
    ...createChatSetupHttp(core),
    ...createChatWorkHttp(core),
    ...createChatSuperviseHttp(core),
    async listMyTenants() {
      const raw = await call<{ items: MyTenant[] }>('GET', '/v1/me/tenants?size=100')
      return raw.items
    },
    async listTenants({ q, status, page, size }: TenantQuery) {
      const raw = await call<Page<Omit<TenantSummary, 'createdAt'> & { createdAt: string }>>(
        'GET',
        `/v1/tenants${query({ q: q?.trim(), status, page, size })}`,
      )
      return pageOf(raw, (t) => ({ ...t, createdAt: at(t.createdAt) }))
    },
    async getTenant(id) {
      return tenantOf(await call<RawTenant>('GET', tenantPath(id)))
    },
    async createTenant(input, idempotencyKey) {
      return tenantOf(
        await call<RawTenant>('POST', '/v1/tenants', {
          body: input,
          headers: { 'Idempotency-Key': idempotencyKey },
        }),
      )
    },
    async renameTenant(id, name) {
      return tenantOf(await call<RawTenant>('PATCH', tenantPath(id), { body: { name } }))
    },
    async suspendTenant(id) {
      return tenantOf(await call<RawTenant>('POST', `${tenantPath(id)}/suspend`))
    },
    async activateTenant(id) {
      return tenantOf(await call<RawTenant>('POST', `${tenantPath(id)}/activate`))
    },
    async listTenantMembers(id, request) {
      const raw = await call<Page<Omit<TenantMember, 'createdAt'> & { createdAt: string }>>(
        'GET',
        `${tenantPath(id)}/memberships${paging(request)}`,
      )
      return pageOf(raw, (m) => ({ ...m, createdAt: at(m.createdAt) }))
    },
    async listTenantAudit(id, request) {
      const raw = await call<Page<Omit<AuditEntry, 'createdAt'> & { createdAt: string }>>(
        'GET',
        `${tenantPath(id)}/audit${paging(request)}`,
      )
      return pageOf(raw, (e) => ({ ...e, createdAt: at(e.createdAt) }))
    },
    async searchUsers(text) {
      const raw = await call<{ items: UserHit[] }>(
        'GET',
        `/v1/platform/users${query({ q: text.trim() })}`,
      )
      return raw.items
    },
  }
}
