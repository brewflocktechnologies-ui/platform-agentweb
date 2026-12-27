import { ApiError, type TenantMember, type TenantStatus } from '@/api'
import { trimChar } from '@/utils/trim'

/** The rule the server enforces on a tenant key, so the form can say so before asking. */
export const TENANT_KEY = /^[a-z][a-z0-9-]{2,62}$/

export const STATUS_LABEL: Record<TenantStatus, string> = {
  PROVISIONING: 'Provisioning',
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  ARCHIVED: 'Archived',
  DELETED: 'Deleted',
}

export const ROLE_LABEL: Record<TenantMember['role'], string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MEMBER: 'Member',
}

const ACTION_LABEL: Record<string, string> = {
  'tenant.created': 'Tenant created',
  'tenant.updated': 'Tenant renamed',
  'tenant.activated': 'Tenant activated',
  'tenant.suspended': 'Tenant suspended',
  'membership.added': 'Member added',
  'membership.updated': 'Member role changed',
  'membership.revoked': 'Member removed',
}

/** A code such as `tenant.suspended` in words; a code this app does not know is shown as it is. */
export const actionLabel = (action: string): string => ACTION_LABEL[action] ?? action

/** A tenant key suggested from a name: lower case, words joined by hyphens. */
export function keyFromName(name: string): string {
  const key = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
  const trimmed = trimChar(key, '-').slice(0, 63)
  return /^[a-z]/.test(trimmed) ? trimmed : ''
}

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`

/** What to tell the person when a tenant change is refused, by what the server answered. */
export function changeError(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback
  if (error.status === 409) return error.message
  if (error.status === 422) return error.message
  if (error.status === 403) return 'You are not allowed to do this.'
  if (error.status === 404) return 'This tenant no longer exists.'
  return fallback
}
