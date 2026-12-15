import { ApiError } from '../errors'
import type { MockEnv, MockWorld } from '../mock/world'
import {
  ALL_CAPABILITIES,
  MODE_NEEDS,
  PLAN_CAPABILITIES,
  type CapabilityAccess,
  type CapabilityCode,
  type Plan,
  type PlanApi,
  type Subscription,
  type SubscriptionStatus,
  type SupportMode,
  type SupportSettings,
} from './plan'

const PLANS = Object.keys(PLAN_CAPABILITIES) as Plan[]
const STATUSES: SubscriptionStatus[] = ['TRIAL', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED']
/** Like the server: these statuses grant the plan's capabilities, the others nothing. */
const RUNNING: string[] = ['TRIAL', 'ACTIVE', 'PAST_DUE']

interface Seed {
  plan: Plan
  status: SubscriptionStatus
  mode: SupportMode
  /** Capabilities a feature flag has not switched on for this tenant. */
  notRolledOut: CapabilityCode[]
}
const SEEDS: Record<string, Seed> = {
  't-acme': {
    plan: 'PROFESSIONAL',
    status: 'ACTIVE',
    mode: 'AI_FIRST',
    notRolledOut: ['AI_HANDOFF', 'SAML'],
  },
  't-globex': { plan: 'STARTER', status: 'TRIAL', mode: 'HUMAN_ONLY', notRolledOut: ['SAML'] },
  't-hooli': { plan: 'ENTERPRISE', status: 'ACTIVE', mode: 'AI_ONLY', notRolledOut: ['SAML'] },
}
const DEFAULT_SEED: Seed = {
  plan: 'STARTER',
  status: 'TRIAL',
  mode: 'HUMAN_ONLY',
  notRolledOut: [],
}

/**
 * The plan part of the mock. A subscription exists for every tenant id (the registry's tenants too, default
 * starter on trial); the support mode and flags belong to the tenants the person is a member of.
 */
export function createPlanMock(env: MockEnv, world: MockWorld): PlanApi {
  const state = new Map<string, Seed>()
  const of = (tenantId: string): Seed => {
    if (!state.has(tenantId)) state.set(tenantId, structuredClone(SEEDS[tenantId] ?? DEFAULT_SEED))
    return state.get(tenantId)!
  }
  const bought = (s: Seed): CapabilityCode[] =>
    RUNNING.includes(s.status) ? PLAN_CAPABILITIES[s.plan] : []
  const settings = (s: Seed, mode: SupportMode): SupportSettings => {
    const missing = MODE_NEEDS[mode].filter((c) => !bought(s).includes(c))
    return { mode, usable: missing.length === 0, missing }
  }
  const subscription = (s: Seed): Subscription => ({
    plan: s.plan,
    status: s.status,
    current: RUNNING.includes(s.status),
    capabilities: [...bought(s)].sort(),
  })

  return {
    getCapabilities: async () => {
      world.tenant()
      const s = of(world.tenantId())
      const capabilities: CapabilityAccess[] = ALL_CAPABILITIES.map((capability) => {
        const entitled = bought(s).includes(capability)
        const rolledOut = !s.notRolledOut.includes(capability)
        return { capability, entitled, rolledOut, allowed: entitled && rolledOut }
      })
      return env.reply({ plan: s.plan, subscriptionStatus: s.status, capabilities })
    },
    getSupportSettings: async () => {
      world.tenant()
      const s = of(world.tenantId())
      return env.reply(settings(s, s.mode))
    },
    setSupportMode: async (mode) => {
      world.require('support.manage')
      const s = of(world.tenantId())
      if (!(mode in MODE_NEEDS)) throw new ApiError(422, 'Unknown support mode')
      const wanted = settings(s, mode)
      if (!wanted.usable) {
        throw new ApiError(422, `The plan does not include ${wanted.missing.join(', ')}`)
      }
      s.mode = mode
      return env.reply(wanted)
    },
    getSubscription: async (tenantId) => env.reply(subscription(of(tenantId))),
    setSubscription: async (tenantId, input) => {
      if (!PLANS.includes(input.plan) || !STATUSES.includes(input.status)) {
        throw new ApiError(422, 'Unknown plan or status')
      }
      const s = of(tenantId)
      s.plan = input.plan
      s.status = input.status
      return env.reply(subscription(s))
    },
  }
}
