import type { OrgsApi } from './areas/orgs'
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

export interface Person {
  id: string
  name: string
  email: string
  presence: 'online' | 'away'
  role: 'Admin' | 'Lead' | 'Agent'
  teams: string[]
  liveLoad: number
  capacity: number
  resolved: number
}

export type ConversationState = 'ai' | 'waiting' | 'assigned' | 'resolved'

export interface Conversation {
  id: string
  customer: string
  preview: string
  /** When the last message arrived, in epoch milliseconds. */
  lastAt: number
  state: ConversationState
  channel: 'web'
  /** The AI is still answering. */
  aiHandling: boolean
  assigneeId: string | null
  mentioned: boolean
}

export interface Inbox {
  conversations: Conversation[]
  resolvedByAi: number
}

export interface Message {
  id: string
  author: 'customer' | 'ai' | 'agent'
  text: string
  at: number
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
  listPeople(): Promise<Person[]>
  getInbox(): Promise<Inbox>
  listMessages(conversationId: string): Promise<Message[]>
  sendMessage(conversationId: string, text: string): Promise<Message>
  takeOver(conversationId: string, userId: string): Promise<Conversation>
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
export interface Api extends BaseApi, TeamApi, OrgsApi, PlanApi {}

export type * from './areas/team'
export type * from './areas/orgs'
export type * from './areas/plan'
