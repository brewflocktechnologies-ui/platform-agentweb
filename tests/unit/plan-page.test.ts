import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { CapabilityAccess, PlanView } from '@/api'
import PlanPage from '@/pages/PlanPage.vue'
import { mountPanel } from './dialog-helper'
import { fakeShell } from './shell-helper'

afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const access = (capability: string, over: Partial<CapabilityAccess> = {}): CapabilityAccess => ({
  capability,
  entitled: true,
  rolledOut: true,
  allowed: true,
  ...over,
})
const view = (over: Partial<PlanView> = {}): PlanView => ({
  plan: 'PROFESSIONAL',
  subscriptionStatus: 'ACTIVE',
  capabilities: [access('HUMAN_CHAT')],
  ...over,
})

async function mountPlan(result: PlanView | ApiError = view(), role: 'OWNER' | 'MEMBER' = 'OWNER') {
  const shell = fakeShell({ role })
  const plan = shell.plan.mockImplementation(() =>
    result instanceof ApiError ? Promise.reject(result) : Promise.resolve(result),
  )
  vi.spyOn(api, 'getSupportSettings').mockResolvedValue({
    mode: 'HUMAN_ONLY',
    usable: true,
    missing: [],
  })
  const wrapper = await mountPanel(PlanPage)
  await flushPromises()
  return { wrapper, plan }
}

describe('PlanPage', () => {
  it('shows the plan, the subscription and what each capability allows', async () => {
    const { wrapper } = await mountPlan(
      view({
        capabilities: [
          access('HUMAN_CHAT'),
          access('AI_CHAT', { entitled: false, allowed: false }),
          access('AUDIT_EXPORT', { rolledOut: false, allowed: false }),
          access('SOMETHING_NEW'),
        ],
      }),
    )
    const text = wrapper.text()
    expect(text).toContain('Professional')
    expect(text).toContain('Active')
    expect(text).toContain('Human-to-human support')
    expect(text).toContain('AI-only support')
    expect(text).toContain('Usable')
    expect(text).toContain('Not in your plan')
    expect(text).toContain('Not rolled out yet')
    expect(text).toContain('SOMETHING_NEW')
  })

  it('shows the support mode card with the capabilities it is given', async () => {
    const { wrapper } = await mountPlan()
    expect(wrapper.text()).toContain('Support mode')
    expect(wrapper.text()).toContain('Human only')
  })

  it('warns when the subscription is not current', async () => {
    const { wrapper } = await mountPlan(view({ subscriptionStatus: 'CANCELLED' }))
    expect(wrapper.text()).toContain('Cancelled')
    expect(wrapper.text()).toContain('The subscription is not current')
  })

  it('does not warn while the payment is only overdue', async () => {
    const { wrapper } = await mountPlan(view({ subscriptionStatus: 'PAST_DUE' }))
    expect(wrapper.text()).toContain('Payment overdue')
    expect(wrapper.text()).not.toContain('The subscription is not current')
  })

  it('says when there are no capabilities', async () => {
    const { wrapper } = await mountPlan(view({ capabilities: [] }))
    expect(wrapper.text()).toContain('No capabilities')
  })

  it('offers to try again when the plan cannot be loaded', async () => {
    const { wrapper, plan } = await mountPlan(new ApiError(500, 'down'))
    expect(wrapper.text()).toContain('The plan could not be loaded.')
    plan.mockResolvedValue(view())
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Try again')!
      .trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Professional'))
  })
})
