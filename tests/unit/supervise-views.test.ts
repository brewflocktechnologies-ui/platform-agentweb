import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { ChatConversation, ChatInbox, ChatMessage } from '@/api/areas/chatTypes'
import AgentsTable from '@/features/chatsupervise/AgentsTable.vue'
import CloseDialog from '@/features/chatsupervise/CloseDialog.vue'
import SuperviseConversations from '@/features/chatsupervise/SuperviseConversations.vue'
import SuperviseThread from '@/features/chatsupervise/SuperviseThread.vue'
import TransferDialog from '@/features/chatsupervise/TransferDialog.vue'
import { button, mountPanel, openDialog, pageText, press, submit } from './dialog-helper'

afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const WS = { workspaceId: 'w-1' }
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
    myLastReadSeq: 0,
    peerLastReadSeq: 0,
    peerLastDeliveredSeq: 0,
    version: 1,
    customer: { contactId: `ct-${id}`, displayName: name },
    assignedAgentUserId: 'u-1',
    ...over,
  }) as ChatConversation
const inboxes: ChatInbox[] = [
  { id: 'i-1', workspaceId: 'w-1', code: 'general', name: 'General', status: 'ACTIVE' },
  { id: 'i-2', workspaceId: 'w-1', code: 'billing', name: 'Billing', status: 'ACTIVE' },
  { id: 'i-3', workspaceId: 'w-1', code: 'old', name: 'Old', status: 'INACTIVE' },
]
const message = (seq: number, over: Partial<ChatMessage> = {}): ChatMessage => ({
  id: `m-${seq}`,
  conversationId: 'c-1',
  seq,
  senderType: 'CUSTOMER',
  participantId: 'ct-1',
  clientMessageId: `cm-${seq}`,
  body: `message ${seq}`,
  createdAt: 1_000 + seq,
  ...over,
})
const person = (userId: string, displayName: string) =>
  ({ userId, displayName, email: `${userId}@x.test`, status: 'ACTIVE' }) as never
const agent = (over: Record<string, unknown> = {}) =>
  ({
    userId: 'u-1',
    status: 'AVAILABLE',
    maxConcurrent: 3,
    activeCount: 1,
    reservedCount: 1,
    connected: true,
    inboxIds: ['i-1', 'i-2'],
    ...over,
  }) as never

/** The lists every supervisor screen reads, faked. */
function fakeWorkspace(over: { conversations?: ChatConversation[]; agents?: unknown[] } = {}) {
  return {
    conversations: vi
      .spyOn(api, 'listWorkspaceConversations')
      .mockResolvedValue({ items: over.conversations ?? [], nextBeforeId: null }),
    inboxes: vi.spyOn(api, 'listSupervisedInboxes').mockResolvedValue(inboxes),
    agents: vi.spyOn(api, 'listSupervisedAgents').mockResolvedValue((over.agents ?? []) as never),
    members: vi
      .spyOn(api, 'listUnitMembers')
      .mockResolvedValue({ items: [person('u-1', 'Olive'), person('u-2', 'Sam')] } as never),
    team: vi.spyOn(api, 'listTeam').mockResolvedValue({ items: [] } as never),
    messages: vi.spyOn(api, 'listSupervisedMessages').mockResolvedValue({
      items: [message(1), message(2, { senderType: 'AGENT', participantId: 'u-1', body: 'Hello' })],
      hasMore: false,
      lastMessageSeq: 2,
    }),
  }
}

describe('SuperviseConversations', () => {
  it('lists the open conversations with customer, subject, inbox and state', async () => {
    const fakes = fakeWorkspace({
      conversations: [
        conversation('c-1', 'Casey'),
        conversation('c-2', 'Robin', {
          inboxId: 'i-2',
          handlingState: 'QUEUED',
          assignedAgentUserId: null,
        }),
      ],
    })
    const wrapper = await mountPanel(SuperviseConversations, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Casey'))
    const text = wrapper.text()
    expect(text).toContain('Subject of Robin')
    expect(text).toContain('General')
    expect(text).toContain('Billing')
    expect(text).toContain('With Olive')
    expect(text).toContain('Queued')
    expect(fakes.conversations).toHaveBeenCalledWith(
      'w-1',
      expect.objectContaining({ lifecycle: 'OPEN', limit: 30 }),
    )
  })

  it('says there are no open conversations', async () => {
    fakeWorkspace()
    const wrapper = await mountPanel(SuperviseConversations, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('No open conversations'))
  })

  it('offers to try again when the list cannot be loaded', async () => {
    const fakes = fakeWorkspace()
    fakes.conversations.mockRejectedValueOnce(new ApiError(500, 'down'))
    const wrapper = await mountPanel(SuperviseConversations, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Try again'))
    fakes.conversations.mockResolvedValue({
      items: [conversation('c-1', 'Casey')],
      nextBeforeId: null,
    })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Try again')!
      .trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Casey'))
  })

  it('loads more when the server has more, and stops when it has not', async () => {
    const fakes = fakeWorkspace()
    fakes.conversations
      .mockResolvedValueOnce({ items: [conversation('c-1', 'Casey')], nextBeforeId: 'c-1' })
      .mockResolvedValueOnce({ items: [conversation('c-2', 'Robin')], nextBeforeId: null })
    const wrapper = await mountPanel(SuperviseConversations, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Casey'))
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Load more')!
      .trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Robin'))
    expect(fakes.conversations.mock.calls[1]![1]).toEqual(
      expect.objectContaining({ beforeId: 'c-1' }),
    )
    expect(wrapper.findAll('button').some((b) => b.text() === 'Load more')).toBe(false)
  })

  it('opens a conversation to read, and goes back to the list', async () => {
    fakeWorkspace({ conversations: [conversation('c-1', 'Casey')] })
    const wrapper = await mountPanel(SuperviseConversations, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Casey'))
    await wrapper.find('[aria-label="Open Subject of Casey from Casey"]').trigger('click')
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Conversation with Casey"]').exists()).toBe(true),
    )
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Back to list')!
      .trigger('click')
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Conversation with Casey"]').exists()).toBe(false),
    )
  })
})

describe('SuperviseThread', () => {
  const props = (c: ChatConversation) => ({
    workspaceId: 'w-1',
    conversation: c,
    inboxes,
    names: { 'u-1': { name: 'Olive', email: 'u-1@x.test' } },
  })

  it('shows who wrote what, in read-only form, with the actions of an open conversation', async () => {
    fakeWorkspace()
    const wrapper = await mountPanel(SuperviseThread, props(conversation('c-1', 'Casey')))
    await vi.waitFor(() => expect(wrapper.text()).toContain('Hello'))
    const text = wrapper.text()
    expect(text).toContain('Subject of Casey')
    expect(text).toContain('message 1')
    expect(text).toContain('Olive')
    expect(text).toContain('You cannot reply from here.')
    const labels = wrapper.findAll('button').map((b) => b.text())
    expect(labels).toEqual(
      expect.arrayContaining(['Back to list', 'Move to inbox', 'Close conversation']),
    )
  })

  it('offers no action on a closed conversation, and says why it closed', async () => {
    fakeWorkspace()
    const closed = conversation('c-1', 'Casey', {
      lifecycle: 'CLOSED',
      closeReason: 'SUPERVISOR_CLOSED',
      closedAt: 3_000,
    })
    const wrapper = await mountPanel(SuperviseThread, props(closed))
    await vi.waitFor(() => expect(wrapper.text()).toContain('Closed by a supervisor'))
    const labels = wrapper.findAll('button').map((b) => b.text())
    expect(labels).not.toContain('Close conversation')
    expect(labels).not.toContain('Move to inbox')
  })

  it('tells the parent to go back', async () => {
    fakeWorkspace()
    const wrapper = await mountPanel(SuperviseThread, props(conversation('c-1', 'Casey')))
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Back to list')!
      .trigger('click')
    expect(wrapper.emitted('back')).toHaveLength(1)
  })

  it('opens the close and the move dialogs', async () => {
    fakeWorkspace()
    const wrapper = await mountPanel(SuperviseThread, props(conversation('c-1', 'Casey')))
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Close conversation')!
      .trigger('click')
    await flushPromises()
    expect(pageText()).toContain('This cannot be undone.')
    await press('Cancel')
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Move to inbox')!
      .trigger('click')
    await flushPromises()
    expect(pageText()).toContain('Move to another inbox')
  })

  it('offers earlier messages when the first one shown is not the first of the conversation', async () => {
    const fakes = fakeWorkspace()
    fakes.messages.mockResolvedValue({
      items: [message(5), message(6)],
      hasMore: true,
      lastMessageSeq: 6,
    })
    const wrapper = await mountPanel(SuperviseThread, props(conversation('c-1', 'Casey')))
    const more = await vi.waitFor(() => {
      const b = wrapper.findAll('button').find((x) => x.text() === 'Load earlier messages')
      expect(b).toBeDefined()
      return b!
    })
    fakes.messages.mockResolvedValueOnce({
      items: [message(3), message(4)],
      hasMore: false,
      lastMessageSeq: 6,
    })
    await more.trigger('click')
    await vi.waitFor(() =>
      expect(fakes.messages).toHaveBeenCalledWith('w-1', 'c-1', { beforeSeq: 5 }),
    )
    await vi.waitFor(() => expect(wrapper.text()).toContain('message 3'))
  })

  it('shows an empty thread, and an error it can retry', async () => {
    const fakes = fakeWorkspace()
    fakes.messages.mockResolvedValue({ items: [], hasMore: false, lastMessageSeq: 0 })
    const empty = await mountPanel(SuperviseThread, props(conversation('c-1', 'Casey')))
    await flushPromises()
    expect(empty.find('[aria-label="Conversation with Casey"]').exists()).toBe(true)
    fakes.messages.mockRejectedValue(new ApiError(500, 'down'))
    const broken = await mountPanel(SuperviseThread, props(conversation('c-2', 'Robin')))
    await flushPromises()
    expect(broken.find('[aria-label="Conversation with Robin"]').exists()).toBe(true)
  })
})

describe('AgentsTable', () => {
  const agents = [
    agent(),
    agent({
      userId: 'u-2',
      status: 'BREAK',
      connected: false,
      inboxIds: [],
      activeCount: 0,
      reservedCount: 0,
    }),
  ]

  it('lists the agents with status, live load, connection and inboxes', async () => {
    fakeWorkspace({ agents })
    const wrapper = await mountPanel(AgentsTable, { ...WS, caption: 'Agents' })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Olive'))
    const text = wrapper.text()
    expect(text).toContain('Sam')
    expect(text).toContain('2 / 3 chats')
    expect(text).toContain('Available')
    expect(text).toContain('On a break')
    expect(text).toContain('Connected')
    expect(text).toContain('Not connected')
    expect(text).toContain('General, Billing')
    expect(text).toContain('None')
  })

  it('filters by name, e-mail, status or inbox', async () => {
    fakeWorkspace({ agents })
    const wrapper = await mountPanel(AgentsTable, { ...WS, caption: 'Agents', search: 'sam' })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Sam'))
    expect(wrapper.text()).not.toContain('Olive')
    await wrapper.setProps({ search: 'billing' })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Olive'))
    expect(wrapper.text()).not.toContain('On a break')
    await wrapper.setProps({ search: 'zzz' })
    await vi.waitFor(() => expect(wrapper.text()).toContain('No people match your search.'))
  })

  it('says when no agents are enrolled, and when they cannot be loaded', async () => {
    fakeWorkspace({ agents: [] })
    const empty = await mountPanel(AgentsTable, { ...WS, caption: 'Agents' })
    await vi.waitFor(() =>
      expect(empty.text()).toContain('No agents are enrolled in this workspace'),
    )
    vi.restoreAllMocks()
    const fakes = fakeWorkspace()
    fakes.agents.mockRejectedValue(new ApiError(500, 'down'))
    const broken = await mountPanel(AgentsTable, { ...WS, caption: 'Agents' })
    await vi.waitFor(() => expect(broken.text()).toContain('Try again'))
  })
})

describe('the supervisor close dialog', () => {
  it('closes the conversation and shuts itself', async () => {
    const close = vi.spyOn(api, 'superviseClose').mockResolvedValue({} as never)
    const wrapper = await openDialog(
      CloseDialog,
      { workspaceId: 'w-1', conversation: conversation('c-1', 'Casey') },
      't-acme',
    )
    await submit()
    await vi.waitFor(() => expect(close).toHaveBeenCalledWith('w-1', 'c-1'))
    await vi.waitFor(() => expect(wrapper.emitted('update:open')!.at(-1)).toEqual([false]))
  })

  it('stays open when the server refuses', async () => {
    vi.spyOn(api, 'superviseClose').mockRejectedValue(new ApiError(500, 'down'))
    const wrapper = await openDialog(
      CloseDialog,
      { workspaceId: 'w-1', conversation: conversation('c-1', 'Casey') },
      't-acme',
    )
    await submit()
    await flushPromises()
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})

describe('the supervisor move dialog', () => {
  const props = { workspaceId: 'w-1', conversation: conversation('c-1', 'Casey'), inboxes }

  it('moves the conversation to the first other active inbox', async () => {
    const transfer = vi.spyOn(api, 'superviseTransfer').mockResolvedValue({} as never)
    const wrapper = await openDialog(TransferDialog, props, 't-acme')
    expect(pageText()).toContain('Move to another inbox')
    await submit()
    await vi.waitFor(() => expect(transfer).toHaveBeenCalledWith('w-1', 'c-1', 'i-2'))
    await vi.waitFor(() => expect(wrapper.emitted('update:open')!.at(-1)).toEqual([false]))
  })

  it('says so when there is no other active inbox, and moves nothing', async () => {
    const transfer = vi.spyOn(api, 'superviseTransfer')
    await openDialog(TransferDialog, { ...props, inboxes: [inboxes[0], inboxes[2]] }, 't-acme')
    expect(pageText()).toContain('No other active inbox is available.')
    await submit()
    expect(transfer).not.toHaveBeenCalled()
    expect(button('Cancel')).toBeDefined()
  })

  it('stays open when the server refuses', async () => {
    vi.spyOn(api, 'superviseTransfer').mockRejectedValue(
      new ApiError(422, 'no', 'CHAT_INBOX_NOT_AVAILABLE'),
    )
    const wrapper = await openDialog(TransferDialog, props, 't-acme')
    await submit()
    await flushPromises()
    expect(wrapper.emitted('update:open')).toBeUndefined()
  })
})
