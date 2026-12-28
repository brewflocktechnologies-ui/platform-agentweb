import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { ChatAssignment } from '@/api/areas/chatTypes'
import { chatAlertCount } from '@/composables/useChatAlerts'
import WorkspaceLayout from '@/layouts/WorkspaceLayout.vue'
import { useTenantStore } from '@/stores/tenant'
import { mountPanel } from './dialog-helper'
import { ME, fakeShell } from './shell-helper'

afterEach(() => {
  Reflect.deleteProperty(window, 'matchMedia')
  chatAlertCount.value = 0
  setActiveTenant(null)
  vi.restoreAllMocks()
})

/** jsdom has no `matchMedia`: a screen that is `narrow` or not, and the listeners it was given. */
function screen(narrow: boolean) {
  const listeners = new Set<(event: { matches: boolean }) => void>()
  const media = {
    matches: narrow,
    addEventListener: (_: string, fn: (event: { matches: boolean }) => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: (event: { matches: boolean }) => void) =>
      listeners.delete(fn),
  }
  Object.defineProperty(window, 'matchMedia', {
    value: vi.fn(() => media),
    configurable: true,
    writable: true,
  })
  return {
    resize(next: boolean) {
      media.matches = next
      listeners.forEach((fn) => fn({ matches: next }))
    },
  }
}

const offer = (): ChatAssignment => ({
  id: 'o-1',
  workspaceId: 'w-1',
  inboxId: 'i-1',
  conversationId: 'c-o-1',
  queueEntryId: 'q-1',
  agentUserId: ME,
  status: 'OFFERED',
  source: 'AUTO',
  offeredAt: Date.now(),
  offerExpiresAt: Date.now() + 600_000,
  acceptedAt: null,
  releasedAt: null,
  subject: 'Order late',
  customerDisplayName: 'Casey',
})

/** The shell of a signed-in person; as an enrolled agent when `offers` are given. */
async function mountLayout(tenantId = 't-acme', offers?: ChatAssignment[]) {
  fakeShell({ role: 'OWNER' })
  vi.spyOn(api, 'getMyAgent').mockImplementation(() =>
    offers
      ? Promise.resolve({
          userId: ME,
          status: 'AVAILABLE',
          maxConcurrent: 3,
          activeCount: 0,
          reservedCount: 0,
          connected: true,
          inboxIds: ['i-1'],
        } as never)
      : Promise.reject(new Error('not an agent')),
  )
  vi.spyOn(api, 'listMyOffers').mockResolvedValue(offers ?? [])
  vi.spyOn(api, 'listMyConversations').mockResolvedValue([])
  vi.spyOn(api, 'heartbeat').mockResolvedValue({
    clientSessionId: 's',
    leaseExpiresAt: Date.now() + 60_000,
  })
  vi.spyOn(api, 'endSession').mockResolvedValue(undefined as never)
  vi.spyOn(api, 'setDeliveredCursor').mockResolvedValue(undefined as never)
  const wrapper = await mountPanel(WorkspaceLayout, {}, tenantId)
  await flushPromises()
  return wrapper
}

describe('WorkspaceLayout', () => {
  it('shows the sidebar beside the page on a wide screen', async () => {
    screen(false)
    const wrapper = await mountLayout()
    expect(wrapper.text()).toContain('Human Agents')
    expect(wrapper.text()).toContain('Inbox')
  })

  it('keeps the menu in a drawer, closed, on a narrow screen', async () => {
    screen(true)
    const wrapper = await mountLayout()
    expect(wrapper.text()).not.toContain('Human Agents')
  })

  it('changes between the two when the screen is resized', async () => {
    const media = screen(false)
    const wrapper = await mountLayout()
    expect(wrapper.text()).toContain('Human Agents')
    media.resize(true)
    await flushPromises()
    expect(wrapper.text()).not.toContain('Human Agents')
    media.resize(false)
    await flushPromises()
    expect(wrapper.text()).toContain('Human Agents')
  })

  it('works where the browser cannot tell the screen width', async () => {
    const wrapper = await mountLayout()
    expect(wrapper.text()).toContain('Human Agents')
  })

  it('moves to the first tenant when the chosen one is not the person’s', async () => {
    screen(false)
    await mountLayout('t-gone')
    await vi.waitFor(() => expect(useTenantStore().activeId).toBe('t-acme'))
  })

  it('shows the offers of an agent under the top bar, on whatever page', async () => {
    screen(false)
    const wrapper = await mountLayout('t-acme', [offer()])
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Chat offer from Casey"]').exists()).toBe(true),
    )
  })

  it('shows no offers to someone who is not an agent', async () => {
    screen(false)
    const wrapper = await mountLayout()
    expect(wrapper.find('.offers').exists()).toBe(false)
  })
})
