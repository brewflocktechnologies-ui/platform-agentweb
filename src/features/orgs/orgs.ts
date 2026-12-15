import { ApiError, type UnitAction, type UnitKind, type UnitRole, type UnitStatus } from '@/api'

export const STATUS_LABEL: Record<UnitStatus, string> = {
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  ARCHIVED: 'Archived',
}

export const ROLE_LABEL: Record<UnitRole, string> = { ADMIN: 'Admin', MEMBER: 'Member' }
export const ROLE_ITEMS = (['ADMIN', 'MEMBER'] as const).map((value) => ({
  label: ROLE_LABEL[value],
  value,
}))
export const isUnitRole = (value: unknown): value is UnitRole =>
  value === 'ADMIN' || value === 'MEMBER'

export const NOUN: Record<UnitKind, string> = {
  organizations: 'organization',
  workspaces: 'workspace',
}

/** What a status change does, in words for the confirmation. Archiving says it is final. */
export function actionText(action: UnitAction, name: string) {
  switch (action) {
    case 'suspend':
      return {
        title: 'Suspend',
        description: `${name} is closed until it is activated again. Nothing in it can be renamed or added to meanwhile.`,
        done: 'suspended',
      }
    case 'activate':
      return { title: 'Activate', description: `${name} opens again.`, done: 'activated' }
    case 'archive':
      return {
        title: 'Archive',
        description: `Archiving is final. ${name} can never be renamed, activated or changed again.`,
        done: 'archived',
      }
  }
}

/** What to tell the person when the server refuses, by what it answered. */
export function orgsError(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback
  if (error.status === 409 || error.status === 422) return error.message
  if (error.status === 403) return 'You are not allowed to do this.'
  if (error.status === 404) return 'This no longer exists.'
  return fallback
}
