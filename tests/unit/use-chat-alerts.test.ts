import { useQueryClient } from '@tanstack/vue-query'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { ChatAssignment, ChatConversation } from '@/api/areas/chatTypes'
import { chatAlertCount, useChatAlerts } from '@/composables/useChatAlerts'
import { useSoundStore } from '@/stores/sound'
import { setChimePlayer } from '@/utils/chime'
import { mountPanel } from './dialog-helper'

const ME = 'u-alex'

/** The shell's use of the composable: mounted once, it shows its count and hands back the query client. */
const Shell = defineComponent({
  setup() {
    const { count } = useChatAlerts()
    const client = useQueryClient()
    return { client, count, ...{} }
  },
  render() {
    return h('output', String(this.count))
  },
})

let titleEl: HTMLTitleElement
beforeEach(() => {
  localStorage.clear()
  titleEl = document.createElement('title')
  titleEl.textContent = 'Inbox'
  document.head.append(titleEl)
  document.title = 'Inbox'
})
afterEach(() => {
  titleEl.remove()
  chatAlertCount.value = 0
  setChimePlayer(() => undefined)
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const conversation = (id: string, over: Partial<ChatConversation> = {}): ChatConversation =>
  ({
    id,
    workspaceId: 'w-1',
    inboxId: 'i-1',
    lifecycle: 'OPEN',
    handlingState: 'HUMAN_ACTIVE',
    subject: 'Order late',
    lastMessageSeq: 3,
    lastMessageAt: 2_000,
    createdAt: 1_000,
    closedAt: null,
    closeReason: null,
    myLastReadSeq: 1,
    peerLastReadSeq: 0,
    peerLastDeliveredSeq: 0,
    version: 1,
    customer: { contactId: `ct-${id}`, displayName: 'Casey' },
    assignedAgentUserId: ME,
    ...over,
  }) as ChatConversation
const offer = (id: string, over: Partial<ChatAssignment> = {}): ChatAssignment => ({
  id,
  workspaceId: 'w-1',
  inboxId: 'i-1',
  conversationId: `c-${id}`,
  queueEntryId: `q-${id}`,
  agentUserId: ME,
  status: 'OFFERED',
  source: 'AUTO',
  offeredAt: Date.now(),
  offerExpiresAt: Date.now() + 600_000,
  acceptedAt: null,
  releasedAt: null,
  subject: 'Order late',
  customerDisplayName: 'Casey',
  ...over,
})

interface Fakes {
  permissions?: string[]
  chatAllowed?: boolean
  agent?: unknown
  offers?: ChatAssignment[]
  mine?: ChatConversation[]
}

/** The server as a signed-in agent of workspace w-1 sees it. */
async function mountShell(fakes: Fakes = {}) {
  vi.spyOn(api, 'listMyTenants').mockResolvedValue([
    { tenantId: 't-acme', tenantKey: 'acme', name: 'Acme', status: 'ACTIVE', role: 'MEMBER' },
  ])
  vi.spyOn(api, 'listMyWorkspaces').mockResolvedValue({
    items: [{ id: 'w-1', name: 'Support', status: 'ACTIVE', createdAt: 1, organizationId: 'o-1' }],
    page: 0,
    size: 20,
    total: 1,
  })
  vi.spyOn(api, 'getWorkspaceContext').mockResolvedValue({
    workspaceId: 'w-1',
    organizationId: 'o-1',
    userId: ME,
    permissions: fakes.permissions ?? ['chat.agent'],
  })
  vi.spyOn(api, 'getCapabilities').mockResolvedValue({
    plan: 'PROFESSIONAL',
    capabilities: [
      {
        capability: 'HUMAN_CHAT',
        entitled: true,
        rolledOut: true,
        allowed: fakes.chatAllowed ?? true,
      },
    ],
  } as never)
  const spies = {
    agent:
      fakes.agent instanceof Error
        ? vi.spyOn(api, 'getMyAgent').mockRejectedValue(fakes.agent)
        : vi.spyOn(api, 'getMyAgent').mockResolvedValue(
            (fakes.agent ?? {
              userId: ME,
              status: 'AVAILABLE',
              maxConcurrent: 3,
              activeCount: 0,
              reservedCount: 0,
              connected: true,
              inboxIds: ['i-1'],
            }) as never,
          ),
    offers: vi.spyOn(api, 'listMyOffers').mockResolvedValue(fakes.offers ?? []),
    mine: vi.spyOn(api, 'listMyConversations').mockResolvedValue(fakes.mine ?? []),
    delivered: vi.spyOn(api, 'setDeliveredCursor').mockResolvedValue(undefined as never),
    heartbeat: vi
      .spyOn(api, 'heartbeat')
      .mockResolvedValue({ clientSessionId: 's', leaseExpiresAt: Date.now() + 60_000 }),
  }
  vi.spyOn(api, 'endSession').mockResolvedValue(undefined as never)
  const wrapper = await mountPanel(Shell)
  await vi.waitFor(() => expect(spies.agent.mock.calls.length + 1).toBeGreaterThan(0))
  await flushPromises()
  return { wrapper, ...spies }
}

describe('useChatAlerts', () => {
  it('counts the open offers and the unread conversations, for the menu and the tab title', async () => {
    const { wrapper } = await mountShell({
      offers: [offer('o-1')],
      mine: [conversation('c-a'), conversation('c-read', { myLastReadSeq: 3 })],
    })
    await vi.waitFor(() => expect(wrapper.text()).toBe('2'))
    expect(chatAlertCount.value).toBe(2)
    expect(document.title).toBe('(2) Inbox')
  })

  it('does not count an offer that has run out', async () => {
    const { wrapper } = await mountShell({
      offers: [offer('o-1', { offerExpiresAt: Date.now() - 1_000 })],
    })
    await flushPromises()
    expect(wrapper.text()).toBe('0')
    expect(document.title).toBe('Inbox')
  })

  it('keeps the count in front when the page sets a new title', async () => {
    const { wrapper } = await mountShell({ offers: [offer('o-1')] })
    await vi.waitFor(() => expect(wrapper.text()).toBe('1'))
    document.title = 'Team'
    await vi.waitFor(() => expect(document.title).toBe('(1) Team'))
  })

  it('takes the count away when the shell goes', async () => {
    const { wrapper } = await mountShell({ offers: [offer('o-1')] })
    await vi.waitFor(() => expect(chatAlertCount.value).toBe(1))
    wrapper.unmount()
    expect(chatAlertCount.value).toBe(0)
    expect(document.title).toBe('Inbox')
  })

  it('keeps the heartbeat going once the person is an agent', async () => {
    const { heartbeat } = await mountShell()
    await vi.waitFor(() => expect(heartbeat).toHaveBeenCalled())
  })

  it('does nothing for someone who is not an enrolled agent', async () => {
    const { wrapper, offers, heartbeat } = await mountShell({
      agent: new ApiError(404, 'not an agent'),
      offers: [offer('o-1')],
    })
    await flushPromises()
    expect(wrapper.text()).toBe('0')
    expect(offers).not.toHaveBeenCalled()
    expect(heartbeat).not.toHaveBeenCalled()
  })

  it('does nothing without the permission to take chats', async () => {
    const { wrapper, agent } = await mountShell({ permissions: [], offers: [offer('o-1')] })
    await flushPromises()
    expect(wrapper.text()).toBe('0')
    expect(agent).not.toHaveBeenCalled()
  })

  it('does nothing when the plan has no human chat', async () => {
    const { wrapper, agent } = await mountShell({ chatAllowed: false })
    await flushPromises()
    expect(wrapper.text()).toBe('0')
    expect(agent).not.toHaveBeenCalled()
  })

  it('tells the server what has arrived in the conversations with unread messages', async () => {
    const { delivered } = await mountShell({
      mine: [conversation('c-alerts', { lastMessageSeq: 5 })],
    })
    await vi.waitFor(() => expect(delivered).toHaveBeenCalledWith('w-1', 'c-alerts', 5))
  })

  describe('the chime', () => {
    async function withNewOffer(on: boolean) {
      const played = vi.fn()
      setChimePlayer(played)
      const shell = await mountShell()
      await flushPromises()
      expect(played).not.toHaveBeenCalled() // the first look is only a baseline
      useSoundStore().on = on
      shell.offers.mockResolvedValue([offer('o-new')])
      await (
        shell.wrapper.vm as unknown as { client: ReturnType<typeof useQueryClient> }
      ).client.invalidateQueries()
      await flushPromises()
      return { played, ...shell }
    }

    it('sounds once for an offer that arrives after the first look', async () => {
      const { played } = await withNewOffer(true)
      await vi.waitFor(() => expect(played).toHaveBeenCalledTimes(1))
    })

    it('stays quiet when the person turned the sound off', async () => {
      const { played, wrapper } = await withNewOffer(false)
      await vi.waitFor(() => expect(wrapper.text()).toBe('1'))
      expect(played).not.toHaveBeenCalled()
    })
  })
})
