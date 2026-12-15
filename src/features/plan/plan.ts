import { ApiError } from '@/api'
import {
  MODE_NEEDS,
  type CapabilityAccess,
  type CapabilityCode,
  type Plan,
  type SubscriptionStatus,
  type SupportMode,
} from '@/api/areas/plan'

export const CAPABILITY_LABEL: Record<CapabilityCode, string> = {
  HUMAN_CHAT: 'Human-to-human support',
  AI_CHAT: 'AI-only support',
  AI_HANDOFF: 'AI-first human handoff',
  AUDIT_EXPORT: 'Audit export',
  SAML: 'Enterprise SAML',
}
/** A code this app does not know is shown as it is. */
export const capabilityLabel = (code: string): string =>
  (CAPABILITY_LABEL as Record<string, string>)[code] ?? code

export const PLAN_LABEL: Record<Plan, string> = {
  STARTER: 'Starter',
  PROFESSIONAL: 'Professional',
  ENTERPRISE: 'Enterprise',
}
export const planLabel = (plan: string): string => (PLAN_LABEL as Record<string, string>)[plan] ?? plan

export const STATUS_LABEL: Record<SubscriptionStatus, string> = {
  TRIAL: 'Trial',
  ACTIVE: 'Active',
  PAST_DUE: 'Payment overdue',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
}
export const statusLabel = (status: string): string =>
  (STATUS_LABEL as Record<string, string>)[status] ?? status

export const PLAN_ITEMS = (Object.keys(PLAN_LABEL) as Plan[]).map((value) => ({
  label: PLAN_LABEL[value],
  value,
}))
export const STATUS_ITEMS = (Object.keys(STATUS_LABEL) as SubscriptionStatus[]).map((value) => ({
  label: STATUS_LABEL[value],
  value,
}))

export const MODE_LABEL: Record<SupportMode, string> = {
  HUMAN_ONLY: 'Human only',
  AI_ONLY: 'AI only',
  AI_FIRST: 'AI first, then a person',
}
export const MODE_HELP: Record<SupportMode, string> = {
  HUMAN_ONLY: 'People answer every conversation.',
  AI_ONLY: 'The AI assistant answers every conversation.',
  AI_FIRST: 'The AI answers first and hands over to a person when needed.',
}
export const MODE_ITEMS = (Object.keys(MODE_LABEL) as SupportMode[]).map((value) => ({
  label: MODE_LABEL[value],
  value,
}))

/** Whether a subscription in this status gives the tenant anything (the server's rule). */
export const grantsAccess = (status: string) => ['TRIAL', 'ACTIVE', 'PAST_DUE'].includes(status)

/** Why a capability cannot be used, or null when it can. */
export function whyNotUsable(access: CapabilityAccess): string | null {
  if (access.allowed) return null
  return access.entitled ? 'Not rolled out yet' : 'Not in your plan'
}

/** What a mode needs that the plan does not include, from what the tenant has bought. */
export function missingFor(mode: SupportMode, capabilities: CapabilityAccess[]): string[] {
  return MODE_NEEDS[mode].filter(
    (code) => !capabilities.some((c) => c.capability === code && c.entitled),
  )
}

const list = (codes: string[]) => codes.map(capabilityLabel).join(', ')

/** The sentence for a plan that lacks what a mode needs. */
export const missingSentence = (codes: string[]) =>
  `Your plan does not include ${list(codes)}. Ask your administrator to upgrade the plan.`

/** What to tell the person when a plan or support change is refused, by what the server answered. */
export function planError(error: unknown, missing: string[] = []): string {
  if (!(error instanceof ApiError)) return 'Please try again.'
  if (error.status === 422) {
    return missing.length > 0
      ? missingSentence(missing)
      : 'Your plan does not include what this needs. Ask your administrator to upgrade the plan.'
  }
  if (error.status === 409) {
    return 'Someone else changed this meanwhile. Reload the page and try again.'
  }
  if (error.status === 403) return 'You are not allowed to do this.'
  if (error.status === 404) return 'This tenant no longer exists.'
  return 'Please try again.'
}
