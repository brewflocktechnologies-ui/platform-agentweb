import { ApiError, type TenantMember, type TenantRole, type TenantStatus } from '@/api'

export const ROLE_LABEL: Record<TenantRole, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MEMBER: 'Member',
}

export const STATUS_LABEL: Record<TenantStatus, string> = {
  PROVISIONING: 'Provisioning',
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  ARCHIVED: 'Archived',
  DELETED: 'Deleted',
}

/** What each person who may manage the team can give. Only someone with tenant.manage can make an owner. */
export const rolesFor = (canManageTenant: boolean): TenantRole[] =>
  canManageTenant ? ['OWNER', 'ADMIN', 'MEMBER'] : ['ADMIN', 'MEMBER']

export const roleItems = (canManageTenant: boolean) =>
  rolesFor(canManageTenant).map((role) => ({ label: ROLE_LABEL[role], value: role }))

/** Whether the person may change or remove this member: an owner's seat is only for owners. The server checks too. */
export const canTouch = (member: TenantMember, canManageTenant: boolean) =>
  member.status === 'ACTIVE' && (member.role !== 'OWNER' || canManageTenant)

/** Is this row the signed-in person? Matched by id, or by e-mail when the session's id is not the user id. */
export const isYou = (member: TenantMember, you?: { id: string; email: string }) =>
  !!you &&
  (member.userId === you.id ||
    (!!member.email && member.email.toLowerCase() === you.email.toLowerCase()))

/** What to tell the person when a team change is refused, by what the server answered. */
export function teamError(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback
  switch (error.status) {
    case 403:
      return 'You are not allowed to do this.'
    case 404:
      return 'This person is no longer on the team. Reload the page.'
    case 409:
      return error.message
    case 422:
      return 'That person is unknown or not active, so they cannot be added.'
    default:
      return fallback
  }
}
