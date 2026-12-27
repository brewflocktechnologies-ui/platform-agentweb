import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { ChatAssignment } from '@/api/areas/chatTypes'
import OfferCards from '@/features/chatwork/OfferCards.vue'
import { useWorkspaceStore } from '@/stores/workspace'
import { mountPanel } from './dialog-helper'

afterEach(() => {
  vi.useRealTimers()
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const offer = (id: string, over: Partial<ChatAssignment> = {}): ChatAssignment => ({
  id,
  workspaceId: 'w-2',
  inboxId: 'i-1',
  conversationId: `c-${id}`,
  queueEntryId: `q-${id}`,
  agentUserId: 'u-alex',
  status: 'OFFERED',
  source: 'AUTO',
  offeredAt: Date.now(),
  offerExpiresAt: Date.now() + 60_000,
  acceptedAt: null,
  releasedAt: null,
  subject: 'Order late',
  customerDisplayName: 'Casey',
  ...over,
})
const mountOffers = (offers: ChatAssignment[]) =>
  mountPanel(OfferCards, { workspaceId: 'w-1', offers })
const click = async (wrapper: Awaited<ReturnType<typeof mountOffers>>, label: string) => {
  await wrapper.find(`[aria-label="${label}"]`).trigger('click')
  await flushPromises()
}

describe('OfferCards', () => {
  it('shows nothing when there are no offers', async () => {
    const wrapper = await mountOffers([])
    expect(wrapper.find('.offers').exists()).toBe(false)
  })

  it('shows each live offer with the customer, subject and time left', async () => {
    const wrapper = await mountOffers([
      offer('o-1'),
      offer('o-2', { customerDisplayName: null, subject: null }),
    ])
    const text = wrapper.text()
    expect(text).toContain('New chat: Casey')
    expect(text).toContain('Order late')
    expect(text).toMatch(/Expires in \d+ s/)
    expect(text).toContain('New chat: A customer')
    expect(text).toContain('No subject')
    expect(wrapper.find('[aria-label="Chat offer from Casey"]').exists()).toBe(true)
  })

  it('takes the chat: accepts in its own workspace, selects it and opens the conversation', async () => {
    const accept = vi.spyOn(api, 'acceptOffer').mockResolvedValue({} as never)
    const wrapper = await mountOffers([offer('o-1')])
    await click(wrapper, 'Accept chat from Casey')
    await vi.waitFor(() => expect(accept).toHaveBeenCalledWith('w-2', 'o-1'))
    await vi.waitFor(() => expect(wrapper.vm.$router.currentRoute.value.path).toBe('/inbox/c-o-1'))
    expect(useWorkspaceStore().activeId).toBe('w-2')
  })

  it('stays where it is when the offer cannot be accepted', async () => {
    vi.spyOn(api, 'acceptOffer').mockRejectedValue(new ApiError(409, 'gone', 'CHAT_OFFER_EXPIRED'))
    const wrapper = await mountOffers([offer('o-1')])
    const before = wrapper.vm.$router.currentRoute.value.path
    await click(wrapper, 'Accept chat from Casey')
    await flushPromises()
    expect(wrapper.vm.$router.currentRoute.value.path).toBe(before)
  })

  it('declines an offer without opening anything', async () => {
    const decline = vi.spyOn(api, 'declineOffer').mockResolvedValue({} as never)
    const wrapper = await mountOffers([offer('o-1')])
    const before = wrapper.vm.$router.currentRoute.value.path
    await click(wrapper, 'Decline chat from Casey')
    await vi.waitFor(() => expect(decline).toHaveBeenCalledWith('w-2', 'o-1'))
    expect(wrapper.vm.$router.currentRoute.value.path).toBe(before)
  })

  it('reports a decline that fails', async () => {
    const decline = vi.spyOn(api, 'declineOffer').mockRejectedValue(new ApiError(500, 'down'))
    const wrapper = await mountOffers([offer('o-1')])
    await click(wrapper, 'Decline chat from Casey')
    await vi.waitFor(() => expect(decline).toHaveBeenCalled())
    await flushPromises()
    expect(wrapper.find('[aria-label="Chat offer from Casey"]').exists()).toBe(true)
  })

  it('replaces an offer that has run out with a note, which can be dismissed', async () => {
    const wrapper = await mountOffers([offer('o-1', { offerExpiresAt: Date.now() - 1_000 })])
    expect(wrapper.find('[aria-label="Chat offer from Casey"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('The offer from Casey expired.')
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Dismiss')!
      .trigger('click')
    expect(wrapper.text()).not.toContain('expired')
  })

  it('names "a customer" in the note when the offer has no name', async () => {
    const wrapper = await mountOffers([
      offer('o-1', { offerExpiresAt: Date.now() - 1_000, customerDisplayName: null }),
    ])
    expect(wrapper.text()).toContain('The offer from a customer expired.')
  })

  it('writes the note once, however often the list refreshes', async () => {
    const expired = offer('o-1', { offerExpiresAt: Date.now() - 1_000 })
    const wrapper = await mountOffers([expired])
    await wrapper.setProps({ offers: [{ ...expired }] })
    await wrapper.setProps({ offers: [{ ...expired }] })
    expect(wrapper.findAll('.offer-note')).toHaveLength(1)
  })

  it('writes a note for an offer the list dropped after its time ran out', async () => {
    // A fixed clock, so the offer is live when shown and over when the list drops it: no waiting on real time.
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(1_000_000)
    const wrapper = await mountOffers([offer('o-1', { offerExpiresAt: 1_005_000 })])
    expect(wrapper.find('[aria-label="Chat offer from Casey"]').exists()).toBe(true)
    vi.setSystemTime(1_006_000)
    await wrapper.setProps({ offers: [] })
    await flushPromises()
    expect(wrapper.text()).toContain('The offer from Casey expired.')
  })

  it('writes no note for an offer that was answered while it still had time', async () => {
    const wrapper = await mountOffers([offer('o-1')])
    await wrapper.setProps({ offers: [] })
    await flushPromises()
    expect(wrapper.text()).not.toContain('expired')
    expect(wrapper.find('.offers').exists()).toBe(false)
  })
})
