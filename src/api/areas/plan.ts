import { getActiveTenant } from '../context'
import { ApiError } from '../errors'
import type { HttpCore } from '../httpCore'

export type Plan = 'STARTER' | 'PROFESSIONAL' | 'ENTERPRISE'
export type SubscriptionStatus = 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED'
export type SupportMode = 'HUMAN_ONLY' | 'AI_ONLY' | 'AI_FIRST'
/** The codes platform-db seeds; the server may send others, which the screens show as they are. */
export type CapabilityCode = 'HUMAN_CHAT' | 'AI_CHAT' | 'AI_HANDOFF' | 'AUDIT_EXPORT' | 'SAML'

/** platform-db's plan seeds (dml V7.1, V10.1). */
export const PLAN_CAPABILITIES: Record<Plan, CapabilityCode[]> = {
  STARTER: ['HUMAN_CHAT'],
  PROFESSIONAL: ['HUMAN_CHAT', 'AI_CHAT', 'AI_HANDOFF'],
  ENTERPRISE: ['HUMAN_CHAT', 'AI_CHAT', 'AI_HANDOFF', 'AUDIT_EXPORT', 'SAML'],
}
export const ALL_CAPABILITIES: CapabilityCode[] = PLAN_CAPABILITIES.ENTERPRISE
/** What a support mode needs, as platform-core's SupportMode enum says. */
export const MODE_NEEDS: Record<SupportMode, CapabilityCode[]> = {
  HUMAN_ONLY: ['HUMAN_CHAT'],
  AI_ONLY: ['AI_CHAT'],
  AI_FIRST: ['AI_CHAT', 'AI_HANDOFF', 'HUMAN_CHAT'],
}

/** One capability for the selected tenant: bought with the plan, switched on by a feature flag, and both. */
export interface CapabilityAccess {
  capability: string
  entitled: boolean
  rolledOut: boolean
  allowed: boolean
}

export interface PlanView {
  plan: string
  subscriptionStatus: string
  capabilities: CapabilityAccess[]
}

export interface SupportSettings {
  mode: SupportMode
  /** False when the plan no longer includes what the mode needs. */
  usable: boolean
  missing: string[]
}

/** A tenant's subscription as the platform administrator sees it. */
export interface Subscription {
  plan: string
  status: string
  /** Whether the subscription grants anything now; if not, `capabilities` is empty. */
  current: boolean
  capabilities: string[]
}

/** The plan part of the `Api`: its types, its methods and the HTTP calls behind them. */
export interface PlanApi {
  /** What the selected tenant can use now. */
  getCapabilities(): Promise<PlanView>
  /** The support mode of the selected tenant. */
  getSupportSettings(): Promise<SupportSettings>
  /** Needs `support.manage`; refused (422) when the plan lacks what the mode needs. */
  setSupportMode(mode: SupportMode): Promise<SupportSettings>
  /** Platform administrator: any tenant's subscription. */
  getSubscription(tenantId: string): Promise<Subscription>
  setSubscription(
    tenantId: string,
    input: { plan: Plan; status: SubscriptionStatus },
  ): Promise<Subscription>
}

export function createPlanHttp(core: HttpCore): PlanApi {
  const { call } = core
  const activePath = () => {
    const id = getActiveTenant()
    if (!id) throw new ApiError(400, 'No tenant is selected')
    return `/v1/tenants/${encodeURIComponent(id)}`
  }
  const tenantPath = (id: string) => `/v1/tenants/${encodeURIComponent(id)}`

  return {
    getCapabilities: () => call<PlanView>('GET', '/v1/me/capabilities', { tenant: true }),
    getSupportSettings: async () =>
      call<SupportSettings>('GET', `${activePath()}/support-settings`),
    setSupportMode: async (mode) =>
      call<SupportSettings>('PATCH', `${activePath()}/support-settings`, { body: { mode } }),
    getSubscription: (tenantId) =>
      call<Subscription>('GET', `${tenantPath(tenantId)}/subscription`),
    setSubscription: (tenantId, input) =>
      call<Subscription>('PUT', `${tenantPath(tenantId)}/subscription`, { body: input }),
  }
}
