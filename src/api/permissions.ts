import type { TenantRole } from './types'

export type Permission =
  | 'tenant.read'
  | 'tenant.manage'
  | 'member.manage'
  | 'organization.manage'
  | 'workspace.manage'
  | 'support.manage'

/**
 * What a tenant role may do, as platform-core's role seeds define it: an owner everything, an admin everything but
 * `tenant.manage` (renaming the tenant, adding an owner), a member only to read. This decides what the screens
 * offer. It never grants anything: the server checks every call and a refusal (403) is explained to the person.
 */
export function roleCan(role: TenantRole | undefined, permission: Permission): boolean {
  if (role === 'OWNER') return true
  if (role === 'ADMIN') return permission !== 'tenant.manage'
  return role === 'MEMBER' && permission === 'tenant.read'
}
