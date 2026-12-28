import { config, flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { ChatConversation, ChatQueueEntry } from '@/api/areas/chatTypes'
import InboxWork from '@/features/inbox/InboxWork.vue'
import { mountPanel } from './dialog-helper'

const setupPlugins = config.global.plugins
const isRouter = (p: unknown) => !!p && typeof p === 'object' && 'push' in p && 'resolve' in p
function swapRouter(router: Router) {
  config.global.plugins = [router, ...setupPlugins.filter((p) => !isRouter(p))]
}

afterEach(() => {
  config.global.plugins = setupPlugins
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const ME = 'u-alex'
const agent = (over: Record<string, unknown> = {}) =>
  ({
    userId: ME,
    status: 'AVAILABLE',
    maxConcurrent: 3,
    activeCount: 1,
    reservedCount: 0,
    connected: true,
    inboxIds: ['i-1'],
    ...over,
  }) as never
const conversation = (id: string, name: string, over: Partial<ChatConversation> = {}) =>
  ({
    id,
    workspaceId: 'w-1',
    inboxId: 'i-1',
    lifecycle: 'OPEN',
    handlingState: 'HUMAN_ACTIVE',
    subject: `Subject of ${name}`,
    lastMessageSeq: 2,
    lastMessageAt: 2_000,
    createdAt: 1_000,
    closedAt: null,
    closeReason: null,
    myLastReadSeq: 2,
    peerLastReadSeq: 0,
    peerLastDeliveredSeq: 0,
    version: 1,
    customer: { contactId: `ct-${id}`, displayName: name },
    assignedAgentUserId: ME,
    ...over,
  }) as ChatConversation
const waitingEntry = (conversationId: string, name: string): ChatQueueEntry => ({
  id: `q-${conversationId}`,
  conversationId,
  inboxId: 'i-1',
  status: 'WAITING',
  queuedAt: 500,
  attemptCount: 0,
  subject: `Subject of ${name}`,
  customerDisplayName: name,
})

interface Fakes {
  agent?: unknown
  mine?: ChatConversation[]
  queue?: ChatQueueEntry[]
}

/** Fakes the server for the inbox, mounts it and goes to `path` (a router with no routes of its own). */
async function mountInbox(fakes: Fakes = {}, path = '/inbox') {
  const spies = {
    agent:
      fakes.agent instanceof Error
        ? vi.spyOn(api, 'getMyAgent').mockRejectedValue(fakes.agent)
        : vi.spyOn(api, 'getMyAgent').mockResolvedValue((fakes.agent ?? agent()) as never),
    mine: vi.spyOn(api, 'listMyConversations').mockResolvedValue(fakes.mine ?? []),
    queue: vi.spyOn(api, 'listQueue').mockResolvedValue(fakes.queue ?? []),
    offers: vi.spyOn(api, 'listMyOffers').mockResolvedValue([]),
    inboxes: vi
      .spyOn(api, 'listInboxesForAgent')
      .mockResolvedValue([
        { id: 'i-1', workspaceId: 'w-1', code: 'g', name: 'General', status: 'ACTIVE' },
      ]),
    messages: vi
      .spyOn(api, 'listChatMessages')
      .mockResolvedValue({ items: [], hasMore: false, lastMessageSeq: 0 }),
    cursor: vi.spyOn(api, 'setReadCursor').mockResolvedValue(undefined as never),
    delivered: vi.spyOn(api, 'setDeliveredCursor').mockResolvedValue(undefined as never),
    detail: vi.spyOn(api, 'getConversation'),
  }
  // The test setup's router has no :id parameter, which the inbox reads from the address.
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/inbox/:id?', component: { template: '<div />' } }],
  })
  swapRouter(router)
  await router.push(path)
  const wrapper = await mountPanel(InboxWork, { workspaceId: 'w-1' })
  await flushPromises()
  return { wrapper, router, ...spies }
}

describe('InboxWork before there is a list', () => {
  it('says so when the person is not an agent of the workspace', async () => {
    const { wrapper } = await mountInbox({ agent: new ApiError(404, 'no', 'CHAT_NOT_FOUND') })
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain('You are not an agent of this workspace'),
    )
  })

  it('offers to try again when the inbox cannot be loaded', async () => {
    const { wrapper, agent: spy } = await mountInbox({ agent: new ApiError(500, 'down') })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Your inbox could not be loaded.'))
    spy.mockResolvedValue(agent())
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Try again')!
      .trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).not.toContain('Your inbox could not be loaded.'))
  })
})

describe('InboxWork with conversations', () => {
  const mine = [
    conversation('c-1', 'Casey', { lastMessageAt: 3_000 }),
    conversation('c-2', 'Robin', { lastMessageAt: 2_000, myLastReadSeq: 0 }),
  ]

  it('lists the conversations and opens one beside the list', async () => {
    const { wrapper, router } = await mountInbox({ mine })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Casey'))
    expect(wrapper.text()).toContain('Robin')
    // The newest is open at once: an address with no conversation opens the first in the list.
    await vi.waitFor(() => expect(router.currentRoute.value.path).toMatch(/^\/inbox\/c-[12]$/))
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label^="Conversation with"]').exists()).toBe(true),
    )
  })

  it('opens the conversation the address names, with its thread', async () => {
    const { wrapper } = await mountInbox({ mine }, '/inbox/c-2')
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Conversation with Robin"]').exists()).toBe(true),
    )
    expect(wrapper.find('[aria-label="Conversation with Casey"]').exists()).toBe(false)
  })

  it('counts a conversation with unread messages as new', async () => {
    const { wrapper } = await mountInbox({ mine })
    await vi.waitFor(() => expect(wrapper.text()).toContain('2 new'))
  })

  it('shows a waiting conversation in the list and opens its waiting panel', async () => {
    const { wrapper } = await mountInbox(
      { mine: [], queue: [waitingEntry('c-9', 'Taylor')] },
      '/inbox/c-9',
    )
    await vi.waitFor(() => expect(wrapper.text()).toContain('Taylor'))
    expect(wrapper.find('[aria-label="Conversation with Taylor"]').exists()).toBe(false)
  })

  it('goes back to the list for an address that names nothing', async () => {
    const { router, detail } = await mountInbox({ mine: [] }, '/inbox/nope')
    detail.mockRejectedValue(new ApiError(404, 'no', 'CHAT_NOT_FOUND'))
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/inbox'))
  })

  it('reads a closed conversation that is in neither list from the server', async () => {
    const closed = conversation('c-7', 'Morgan', {
      lifecycle: 'CLOSED',
      closedAt: 2_500,
      assignedAgentUserId: null,
    })
    const { wrapper, detail, router } = await mountInbox({ mine }, '/inbox/c-1')
    detail.mockResolvedValue(closed)
    await router.push('/inbox/c-7')
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Conversation with Morgan"]').exists()).toBe(true),
    )
    expect(wrapper.text()).toContain('This chat is closed.')
  })

  it('does not show a conversation of another agent that is not closed', async () => {
    const theirs = conversation('c-8', 'Jordan', { assignedAgentUserId: 'u-other' })
    const { wrapper, detail, router } = await mountInbox({ mine }, '/inbox/c-1')
    detail.mockResolvedValue(theirs)
    await router.push('/inbox/c-8')
    await flushPromises()
    expect(wrapper.find('[aria-label="Conversation with Jordan"]').exists()).toBe(false)
  })

  it('keeps showing the list when one of the pollers fails', async () => {
    const { wrapper, offers } = await mountInbox({ mine })
    offers.mockRejectedValue(new ApiError(500, 'down'))
    await vi.waitFor(() => expect(wrapper.text()).toContain('Casey'))
  })
})

describe('InboxWork with nothing to show', () => {
  it('says nothing is open, and stays on the list', async () => {
    const { wrapper, router } = await mountInbox({ mine: [] })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Nothing open right now.'))
    expect(router.currentRoute.value.path).toBe('/inbox')
  })

  it('does not ask for a queue when the agent has no inbox', async () => {
    const { wrapper, queue } = await mountInbox({ mine: [], agent: agent({ inboxIds: [] }) })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Nothing open right now.'))
    expect(queue).not.toHaveBeenCalled()
  })
})
