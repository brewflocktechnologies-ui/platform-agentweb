import { ApiError } from '../errors'
import { at, pageOf, type HttpCore } from '../httpCore'
import type { Page, PageRequest, Tenant, TenantMember, TenantRole, UserHit } from '../types'

export type { UserHit }

/** The team part of the `Api`: its types, its methods and the HTTP calls behind them. All run in the selected tenant. */
export interface TeamApi {
  /** The selected tenant (tenant.read). */
  getMyTenant(): Promise<Tenant>
  /** Needs tenant.manage; refused (409) unless the tenant is active. */
  renameMyTenant(name: string): Promise<Tenant>
  /** Members with name and e-mail, newest first (member.manage). */
  listTeam(request: PageRequest): Promise<Page<TenantMember>>
  /** The active user with exactly this e-mail address (any case), or null: a partial address finds no one. */
  lookupUser(email: string): Promise<UserHit | null>
  /** Adding an owner needs tenant.manage. Repeating it changes nothing; 409 when the person has another role. */
  addMember(input: { userId: string; role: TenantRole }): Promise<TenantMember>
  /** 404 not in this tenant; 409 the last owner, or not active. */
  changeMemberRole(membershipId: string, role: TenantRole): Promise<TenantMember>
  /** 404 not in this tenant; 409 the last owner. Repeating it changes nothing. */
  removeMember(membershipId: string): Promise<TenantMember>
}

interface RawTenant extends Omit<Tenant, 'createdAt' | 'updatedAt'> {
  createdAt: string
  updatedAt: string
}
interface RawMember extends Omit<TenantMember, 'createdAt' | 'displayName' | 'email'> {
  displayName?: string | null
  email?: string | null
  createdAt: string
  revokedAt?: string | null
}

const tenantOf = (t: RawTenant): Tenant => ({
  ...t,
  createdAt: at(t.createdAt),
  updatedAt: at(t.updatedAt),
})
// Add, change and remove answer without names; the list has them.
const memberOf = (m: RawMember): TenantMember => ({
  id: m.id,
  userId: m.userId,
  displayName: m.displayName ?? null,
  email: m.email ?? null,
  role: m.role,
  status: m.status,
  createdAt: at(m.createdAt),
})

export function createTeamHttp({ call, query, paging }: HttpCore): Partial<TeamApi> {
  const path = (id: string) => `/v1/memberships/${encodeURIComponent(id)}`
  return {
    async getMyTenant() {
      return tenantOf(await call<RawTenant>('GET', '/v1/tenant', { tenant: true }))
    },
    async renameMyTenant(name) {
      return tenantOf(
        await call<RawTenant>('PATCH', '/v1/tenant', { tenant: true, body: { name } }),
      )
    },
    async listTeam(request) {
      const raw = await call<Page<RawMember>>('GET', `/v1/memberships${paging(request)}`, {
        tenant: true,
      })
      return pageOf(raw, memberOf)
    },
    async lookupUser(email) {
      try {
        return await call<UserHit>('GET', `/v1/memberships/lookup${query({ email })}`, {
          tenant: true,
        })
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null
        throw error
      }
    },
    async addMember(input) {
      return memberOf(
        await call<RawMember>('POST', '/v1/memberships', { tenant: true, body: input }),
      )
    },
    async changeMemberRole(membershipId, role) {
      return memberOf(
        await call<RawMember>('PATCH', path(membershipId), { tenant: true, body: { role } }),
      )
    },
    async removeMember(membershipId) {
      return memberOf(await call<RawMember>('DELETE', path(membershipId), { tenant: true }))
    },
  }
}
