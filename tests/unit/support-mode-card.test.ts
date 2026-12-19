import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { CapabilityAccess, MyTenant, SupportMode, SupportSettings, TenantRole } from '@/api'
import SupportModeCard from '@/features/plan/SupportModeCard.vue'
import { mountPanel, pageText, submit } from './dialog-helper'

afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const access = (capability: string, entitled = true): CapabilityAccess => ({
  capability,
  entitled,
  rolledOut: true,
  allowed: entitled,
})
const PRO = [access('HUMAN_CHAT'), access('AI_CHAT'), access('AI_HANDOFF')]
const STARTER = [access('HUMAN_CHAT'), access('AI_CHAT', false), access('AI_HANDOFF', false)]
const settings = (mode: SupportMode, over: Partial<SupportSettings> = {}): SupportSettings => ({
  mode,
  usable: true,
  missing: [],
  ...over,
})

async function mountCard(
  current: SupportSettings | ApiError,
  capabilities = PRO,
  role: TenantRole = 'OWNER',
) {
  const mine: MyTenant[] = [
    { tenantId: 't-acme', tenantKey: 'acme', name: 'Acme', status: 'ACTIVE', role },
  ]
  vi.spyOn(api, 'listMyTenants').mockResolvedValue(mine)
  const get = vi
    .spyOn(api, 'getSupportSettings')
    .mockImplementation(() =>
      current instanceof ApiError ? Promise.reject(current) : Promise.resolve(current),
    )
  const wrapper = await mountPanel(SupportModeCard, { capabilities })
  await flushPromises()
  return { wrapper, get }
}
type Wrapper = Awaited<ReturnType<typeof mountCard>>['wrapper']
const choose = (wrapper: Wrapper, mode: SupportMode) =>
  wrapper.findComponent({ name: 'PSelect' }).vm.$emit('update:modelValue', mode)
const changeButton = (wrapper: Wrapper) =>
  wrapper.findAll('button').find((b) => b.text() === 'Change mode')!

describe('SupportModeCard', () => {
  it('shows the current mode and what it means', async () => {
    const { wrapper } = await mountCard(settings('AI_FIRST'))
    const text = wrapper.text()
    expect(text).toContain('AI first, then a person')
    expect(text).toContain('Usable')
    expect(text).toContain('The AI answers first and hands over to a person when needed.')
  })

  it('says when the mode cannot be used because the plan changed', async () => {
    const { wrapper } = await mountCard(
      settings('AI_ONLY', { usable: false, missing: ['AI_CHAT'] }),
      STARTER,
    )
    expect(wrapper.text()).toContain('Not usable')
    expect(wrapper.find('[role="alert"]').text()).toContain('Your plan does not include')
  })

  it('keeps the change button off until another mode is chosen', async () => {
    const { wrapper } = await mountCard(settings('HUMAN_ONLY'))
    expect(changeButton(wrapper).attributes('disabled')).toBeDefined()
    choose(wrapper, 'AI_ONLY')
    await flushPromises()
    expect(changeButton(wrapper).attributes('disabled')).toBeUndefined()
  })

  it('warns before choosing a mode the plan does not include', async () => {
    const { wrapper } = await mountCard(settings('HUMAN_ONLY'), STARTER)
    choose(wrapper, 'AI_FIRST')
    await flushPromises()
    expect(wrapper.text()).toContain('Your plan does not include')
  })

  it('confirms and changes the mode', async () => {
    const set = vi.spyOn(api, 'setSupportMode').mockResolvedValue(settings('AI_ONLY'))
    const { wrapper } = await mountCard(settings('HUMAN_ONLY'))
    choose(wrapper, 'AI_ONLY')
    await flushPromises()
    await changeButton(wrapper).trigger('click')
    await flushPromises()
    expect(pageText()).toContain('Support will answer as: AI only.')
    await submit()
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith('AI_ONLY'))
    await vi.waitFor(() => expect(pageText()).not.toContain('Support will answer as'))
  })

  it('explains a refusal in the dialog and reloads the setting', async () => {
    vi.spyOn(api, 'setSupportMode').mockRejectedValue(new ApiError(422, 'plan'))
    const { wrapper, get } = await mountCard(settings('HUMAN_ONLY'), STARTER)
    choose(wrapper, 'AI_ONLY')
    await flushPromises()
    await changeButton(wrapper).trigger('click')
    await flushPromises()
    await submit()
    await vi.waitFor(() => expect(pageText()).toContain('Your plan does not include'))
    expect(get.mock.calls.length).toBeGreaterThan(1)
  })

  it('only shows the mode to a member', async () => {
    const { wrapper } = await mountCard(settings('HUMAN_ONLY'), PRO, 'MEMBER')
    expect(wrapper.text()).toContain('changing it needs an owner or an admin')
    expect(wrapper.findAll('button').some((b) => b.text() === 'Change mode')).toBe(false)
  })

  it('offers to try again when the setting cannot be loaded', async () => {
    const { wrapper, get } = await mountCard(new ApiError(500, 'down'))
    expect(wrapper.text()).toContain('The support mode could not be loaded.')
    get.mockResolvedValue(settings('HUMAN_ONLY'))
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Try again')!
      .trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Human only'))
  })
})
