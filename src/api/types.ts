import type { ChatSetupApi } from './areas/chatSetup'
import type { ChatSuperviseApi } from './areas/chatSupervise'
import type { ChatWorkApi } from './areas/chatWork'
import type { OrgsApi } from './areas/orgs'
import type { WorkspaceContextApi } from './areas/workspaceContext'
import type { PlanApi } from './areas/plan'
import type { TeamApi } from './areas/team'

export interface User {
  id: string
  name: string
  email: string
  role: string
}

export interface Agent {
  id: string
  name: string
  description: string
  status: 'active'
  footnote: string
}

export interface NewAgent {
  name: string
  description: string
}

export interface Kpi {
  id: string
  label: string
  value: string
  note: string
}

export interface Notification {
  id: string
  title: string
  source: string
  at: number
  unread: boolean
}

export type TenantRole = 'OWNER' | 'ADMIN' | 'MEMBER'

/** A tenant the signed-in person belongs to, with their role in it. */
export interface MyTenant {
  tenantId: string
  tenantKey: string
  name: string
  status: TenantStatus
  role: TenantRole
}

export type TenantStatus = 'PROVISIONING' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED' | 'DELETED'

export interface Tenant {
  id: string
  tenantKey: string
  name: string
  status: TenantStatus
  createdAt: number
  updatedAt: number
}

/** A row of the tenant registry. */
export interface TenantSummary {
  id: string
  tenantKey: string
  name: string
  status: TenantStatus
  createdAt: number
  activeMembers: number
  /** The code of the current plan, or null. */
  plan: string | null
}

export interface NewTenant {
  tenantKey: string
  name: string
  ownerUserId: string
}

export interface TenantMember {
  id: string
  userId: string
  displayName: string | null
  email: string | null
  role: TenantRole
  status: 'INVITED' | 'ACTIVE' | 'REVOKED'
  createdAt: number
}

export interface AuditEntry {
  id: string
  actorUserId: string | null
  /** A code such as tenant.suspended. */
  action: string
  resourceType: string
  resourceId: string | null
  createdAt: number
}

/** A user a tenant owner can be chosen from. */
export interface UserHit {
  id: string
  displayName: string | null
  email: string | null
}

export interface Page<T> {
  items: T[]
  page: number
  size: number
  total: number
}

export interface PageRequest {
  page: number
  size: number
}

export interface TenantQuery extends PageRequest {
  q?: string
  status?: TenantStatus
}

/** The calls the first screens needed. The areas (team, organizations, plan) add theirs in `./areas`. */
export interface BaseApi {
  getCurrentUser(): Promise<User>
  listAgents(): Promise<Agent[]>
  createAgent(input: NewAgent): Promise<Agent>
  listKpis(): Promise<Kpi[]>
  listNotifications(): Promise<Notification[]>
  markAllNotificationsRead(): Promise<void>
  clearNotifications(): Promise<void>
  /** The tenant registry; for platform administrators. */
  listTenants(query: TenantQuery): Promise<Page<TenantSummary>>
  getTenant(id: string): Promise<Tenant>
  /** The same key with the same request creates the tenant once. */
  createTenant(input: NewTenant, idempotencyKey: string): Promise<Tenant>
  renameTenant(id: string, name: string): Promise<Tenant>
  suspendTenant(id: string): Promise<Tenant>
  activateTenant(id: string): Promise<Tenant>
  listTenantMembers(id: string, request: PageRequest): Promise<Page<TenantMember>>
  listTenantAudit(id: string, request: PageRequest): Promise<Page<AuditEntry>>
  /** Active users whose e-mail starts with the text (two characters or more). */
  searchUsers(query: string): Promise<UserHit[]>
  /** The tenants the signed-in person belongs to, each with their role. */
  listMyTenants(): Promise<MyTenant[]>
}

/** Everything the screens ask a server for. The mock implements it from JSON files. */
export interface Api
  extends
    BaseApi,
    TeamApi,
    OrgsApi,
    PlanApi,
    ChatSetupApi,
    ChatWorkApi,
    ChatSuperviseApi,
    WorkspaceContextApi {}

export type * from './areas/team'
export type * from './areas/orgs'
export type * from './areas/plan'
export type * from './areas/chatTypes'
export type * from './areas/workspaceContext'
export type * from './areas/chatSetup'
export type * from './areas/chatWork'
export type * from './areas/chatSupervise'
