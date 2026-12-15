import { at, pageOf, type HttpCore } from '../httpCore'
import type { Page, PageRequest, TenantMember } from '../types'

export type UnitStatus = 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED'
export type UnitRole = 'ADMIN' | 'MEMBER'
export type UnitKind = 'organizations' | 'workspaces'
export type UnitAction = 'suspend' | 'activate' | 'archive'

export interface Organization {
  id: string
  name: string
  status: UnitStatus
  createdAt: number
}

export interface Workspace extends Organization {
  organizationId: string
}

export interface UnitMember {
  id: string
  userId: string
  displayName: string | null
  email: string | null
  role: UnitRole
  status: 'ACTIVE' | 'REVOKED'
  createdAt: number
}

/** The orgs part of the `Api`: organizations, their workspaces and the memberships of both. */
export interface OrgsApi {
  listOrganizations(request: PageRequest): Promise<Page<Organization>>
  /** The same key with the same name creates the organization once. */
  createOrganization(name: string, idempotencyKey: string): Promise<Organization>
  getOrganization(id: string): Promise<Organization>
  renameOrganization(id: string, name: string): Promise<Organization>
  listWorkspaces(organizationId: string, request: PageRequest): Promise<Page<Workspace>>
  createWorkspace(organizationId: string, name: string, idempotencyKey: string): Promise<Workspace>
  getWorkspace(id: string): Promise<Workspace>
  renameWorkspace(id: string, name: string): Promise<Workspace>
  /** The workspaces the signed-in person belongs to. */
  listMyWorkspaces(request: PageRequest): Promise<Page<Workspace>>
  /** Archiving is final. Asking for the state it already has changes nothing. */
  setUnitStatus(unit: UnitKind, id: string, action: UnitAction): Promise<Organization>
  listUnitMembers(unit: UnitKind, id: string, request: PageRequest): Promise<Page<UnitMember>>
  addUnitMember(
    unit: UnitKind,
    id: string,
    input: { userId: string; role: UnitRole },
  ): Promise<UnitMember>
  changeUnitMemberRole(
    unit: UnitKind,
    id: string,
    membershipId: string,
    role: UnitRole,
  ): Promise<UnitMember>
  /** Revokes the membership; the person stays in the tenant. */
  removeUnitMember(unit: UnitKind, id: string, membershipId: string): Promise<UnitMember>
  /** Who can be added: the tenant's active members (needs member.manage). */
  listPeopleToAdd(request: PageRequest): Promise<Page<TenantMember>>
}

type Dated<T> = Omit<T, 'createdAt'> & { createdAt: string }

const orgOf = (r: Dated<Organization>): Organization => ({ ...r, createdAt: at(r.createdAt) })
const workspaceOf = (r: Dated<Workspace>): Workspace => ({ ...r, createdAt: at(r.createdAt) })
const memberOf = (r: Dated<UnitMember>): UnitMember => ({ ...r, createdAt: at(r.createdAt) })
const personOf = (r: Dated<TenantMember>): TenantMember => ({ ...r, createdAt: at(r.createdAt) })

export function createOrgsHttp(core: HttpCore): Partial<OrgsApi> {
  const { call, paging } = core
  const path = (unit: UnitKind, id: string) => `/v1/${unit}/${encodeURIComponent(id)}`
  const key = (k: string) => ({ 'Idempotency-Key': k })

  return {
    async listOrganizations(request) {
      const raw = await call<Page<Dated<Organization>>>(
        'GET',
        `/v1/organizations${paging(request)}`,
        { tenant: true },
      )
      return pageOf(raw, orgOf)
    },
    async createOrganization(name, idempotencyKey) {
      return orgOf(
        await call<Dated<Organization>>('POST', '/v1/organizations', {
          tenant: true,
          body: { name },
          headers: key(idempotencyKey),
        }),
      )
    },
    async getOrganization(id) {
      return orgOf(
        await call<Dated<Organization>>('GET', path('organizations', id), { tenant: true }),
      )
    },
    async renameOrganization(id, name) {
      return orgOf(
        await call<Dated<Organization>>('PATCH', path('organizations', id), {
          tenant: true,
          body: { name },
        }),
      )
    },
    async listWorkspaces(organizationId, request) {
      const raw = await call<Page<Dated<Workspace>>>(
        'GET',
        `${path('organizations', organizationId)}/workspaces${paging(request)}`,
        { tenant: true },
      )
      return pageOf(raw, workspaceOf)
    },
    async createWorkspace(organizationId, name, idempotencyKey) {
      return workspaceOf(
        await call<Dated<Workspace>>(
          'POST',
          `${path('organizations', organizationId)}/workspaces`,
          {
            tenant: true,
            body: { name },
            headers: key(idempotencyKey),
          },
        ),
      )
    },
    async getWorkspace(id) {
      return workspaceOf(
        await call<Dated<Workspace>>('GET', path('workspaces', id), { tenant: true }),
      )
    },
    async renameWorkspace(id, name) {
      return workspaceOf(
        await call<Dated<Workspace>>('PATCH', path('workspaces', id), {
          tenant: true,
          body: { name },
        }),
      )
    },
    async listMyWorkspaces(request) {
      const raw = await call<Page<Dated<Workspace>>>('GET', `/v1/me/workspaces${paging(request)}`, {
        tenant: true,
      })
      return pageOf(raw, workspaceOf)
    },
    async setUnitStatus(unit, id, action) {
      return orgOf(
        await call<Dated<Organization>>('POST', `${path(unit, id)}/${action}`, { tenant: true }),
      )
    },
    async listUnitMembers(unit, id, request) {
      const raw = await call<Page<Dated<UnitMember>>>(
        'GET',
        `${path(unit, id)}/memberships${paging(request)}`,
        { tenant: true },
      )
      return pageOf(raw, memberOf)
    },
    async addUnitMember(unit, id, input) {
      return memberOf(
        await call<Dated<UnitMember>>('POST', `${path(unit, id)}/memberships`, {
          tenant: true,
          body: input,
        }),
      )
    },
    async changeUnitMemberRole(unit, id, membershipId, role) {
      return memberOf(
        await call<Dated<UnitMember>>(
          'PATCH',
          `${path(unit, id)}/memberships/${encodeURIComponent(membershipId)}`,
          { tenant: true, body: { role } },
        ),
      )
    },
    async removeUnitMember(unit, id, membershipId) {
      return memberOf(
        await call<Dated<UnitMember>>(
          'DELETE',
          `${path(unit, id)}/memberships/${encodeURIComponent(membershipId)}`,
          { tenant: true },
        ),
      )
    },
    async listPeopleToAdd(request) {
      const raw = await call<Page<Dated<TenantMember>>>(
        'GET',
        `/v1/memberships${paging(request)}`,
        { tenant: true },
      )
      return pageOf(raw, personOf)
    },
  }
}
