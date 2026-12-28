import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { ChatConversation, ChatInbox, ChatMessage } from '@/api/areas/chatTypes'
import ChatThread from '@/features/inbox/ChatThread.vue'
import { mountPanel, pageText } from './dialog-helper'

afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const ME = 'u-alex'
const conversation = (over: Partial<ChatConversation> = {}): ChatConversation => ({
  id: 'c-1',
  workspaceId: 'w-1',
  inboxId: 'i-1',
  lifecycle: 'OPEN',
  handlingState: 'HUMAN_ACTIVE',
  subject: 'Order late',
  lastMessageSeq: 3,
  lastMessageAt: 1_000,
  createdAt: 500,
  closedAt: null,
  closeReason: null,
  myLastReadSeq: 0,
  peerLastReadSeq: 0,
  peerLastDeliveredSeq: 0,
  version: 1,
  customer: { contactId: 'ct-1', displayName: 'Casey' },
  assignedAgentUserId: ME,
  ...over,
})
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
const THREAD = [
  message(1),
  message(2, { senderType: 'AGENT', participantId: ME }),
  message(3, { senderType: 'AGENT', participantId: 'u-other' }),
]
const inboxes: ChatInbox[] = [
  { id: 'i-1', workspaceId: 'w-1', code: 'general', name: 'General', status: 'ACTIVE' },
  { id: 'i-2', workspaceId: 'w-1', code: 'billing', name: 'Billing', status: 'ACTIVE' },
]

/** Fakes what the thread asks the server, and mounts it. */
async function mountThread(over: Partial<ChatConversation> = {}, items: ChatMessage[] = THREAD) {
  const list = vi
    .spyOn(api, 'listChatMessages')
    .mockResolvedValue({ items, hasMore: false, lastMessageSeq: items.at(-1)?.seq ?? 0 })
  const cursor = vi.spyOn(api, 'setReadCursor').mockResolvedValue(undefined as never)
  const delivered = vi.spyOn(api, 'setDeliveredCursor').mockResolvedValue(undefined as never)
  const typing = vi.spyOn(api, 'sendTyping').mockResolvedValue(undefined as never)
  const wrapper = await mountPanel(ChatThread, {
    workspaceId: 'w-1',
    conversation: conversation(over),
    inboxes,
    meId: ME,
  })
  await vi.waitFor(() => expect(list).toHaveBeenCalled())
  await flushPromises()
  return { wrapper, list, cursor, delivered, typing }
}
const reply = (wrapper: Awaited<ReturnType<typeof mountThread>>['wrapper']) => ({
  box: wrapper.find('textarea'),
  send: () => wrapper.findAll('button').find((b) => b.text().includes('Send Reply')),
})

describe('ChatThread of a conversation that is mine', () => {
  it('shows the customer, the messages with who wrote them, and the actions', async () => {
    const { wrapper } = await mountThread()
    await vi.waitFor(() => expect(wrapper.text()).toContain('message 3'))
    const text = wrapper.text()
    expect(text).toContain('Casey')
    expect(text).toContain('Order late')
    expect(text).toContain('Yours')
    expect(text).toContain('message 1')
    expect(text).toContain('You')
    expect(text).toContain('Support team')
    expect(wrapper.findAll('button').map((b) => b.text())).toEqual(
      expect.arrayContaining(['Transfer', 'Close chat']),
    )
    expect(reply(wrapper).box.exists()).toBe(true)
  })

  it('tells the server what was delivered and what has been read', async () => {
    // Its own conversation id: the page keeps one tracker that never repeats a value it has already sent.
    const { delivered, cursor } = await mountThread({ id: 'c-receipts' })
    await vi.waitFor(() => expect(delivered).toHaveBeenCalledWith('w-1', 'c-receipts', 1))
    await vi.waitFor(() => expect(cursor).toHaveBeenCalledWith('w-1', 'c-receipts', 3))
  })

  it('does not move the read cursor when everything is read, or when the tab is hidden', async () => {
    const read = await mountThread({ myLastReadSeq: 3 })
    await flushPromises()
    expect(read.cursor).not.toHaveBeenCalled()
    vi.restoreAllMocks()
    const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    const hidden = await mountThread({ myLastReadSeq: 0 })
    await flushPromises()
    expect(hidden.cursor).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it('sends a reply, clears the box and keeps nothing as a draft', async () => {
    const sent = message(4, { senderType: 'AGENT', participantId: ME, body: 'On it' })
    const send = vi.spyOn(api, 'sendChatMessage').mockResolvedValue(sent)
    const { wrapper } = await mountThread()
    const { box, send: button } = reply(wrapper)
    await box.setValue('On it')
    await button()!.trigger('click')
    await vi.waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        'w-1',
        'c-1',
        expect.objectContaining({ body: 'On it', clientMessageId: expect.any(String) }),
      ),
    )
    await vi.waitFor(() => expect((box.element as HTMLTextAreaElement).value).toBe(''))
  })

  it('keeps the text and the same message id when a send fails, and sends it again on Retry', async () => {
    const send = vi
      .spyOn(api, 'sendChatMessage')
      .mockRejectedValueOnce(new ApiError(500, 'down'))
      .mockResolvedValue(message(4, { senderType: 'AGENT', participantId: ME, body: 'On it' }))
    const { wrapper } = await mountThread()
    const { box, send: button } = reply(wrapper)
    await box.setValue('On it')
    await button()!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Your reply was not sent'))
    expect((box.element as HTMLTextAreaElement).value).toBe('On it')
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Retry')!
      .trigger('click')
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2))
    expect(send.mock.calls[1]![2].clientMessageId).toBe(send.mock.calls[0]![2].clientMessageId)
    await vi.waitFor(() => expect(wrapper.text()).not.toContain('Your reply was not sent'))
  })

  it('does not send text that is only spaces', async () => {
    const send = vi.spyOn(api, 'sendChatMessage')
    const { wrapper } = await mountThread()
    const { box, send: button } = reply(wrapper)
    await box.setValue('   ')
    await button()?.trigger('click')
    await flushPromises()
    expect(send).not.toHaveBeenCalled()
  })

  it('says it is typing while the agent writes, and stops when the box is emptied', async () => {
    const { wrapper, typing } = await mountThread()
    const { box } = reply(wrapper)
    await box.setValue('Hel')
    await vi.waitFor(() => expect(typing).toHaveBeenCalledWith('w-1', 'c-1', true))
    await box.setValue('')
    await vi.waitFor(() => expect(typing).toHaveBeenCalledWith('w-1', 'c-1', false))
  })

  it('offers earlier messages when the first one is not the first of the conversation', async () => {
    const { wrapper, list } = await mountThread({}, [message(5), message(6)])
    const more = await vi.waitFor(() => {
      const b = wrapper.findAll('button').find((x) => x.text() === 'Load earlier messages')
      expect(b).toBeDefined()
      return b!
    })
    list.mockResolvedValueOnce({
      items: [message(3), message(4)],
      hasMore: false,
      lastMessageSeq: 6,
    })
    await more.trigger('click')
    await vi.waitFor(() => expect(list).toHaveBeenCalledWith('w-1', 'c-1', { beforeSeq: 5 }))
    await vi.waitFor(() => expect(wrapper.text()).toContain('message 3'))
  })

  it('opens the close and the transfer dialogs', async () => {
    const { wrapper } = await mountThread()
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Close chat')!
      .trigger('click')
    await flushPromises()
    expect(pageText()).toContain('Casey')
    expect(document.querySelector('form')).not.toBeNull()
    document.querySelector<HTMLButtonElement>('button[type="button"]')?.click()
  })

  it('opens the transfer dialog', async () => {
    const { wrapper } = await mountThread()
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Transfer')!
      .trigger('click')
    await flushPromises()
    expect(document.querySelector('form')).not.toBeNull()
  })

  it('still shows the conversation header when the messages cannot be loaded', async () => {
    vi.spyOn(api, 'listChatMessages').mockRejectedValue(new ApiError(500, 'down'))
    const wrapper = await mountPanel(ChatThread, {
      workspaceId: 'w-1',
      conversation: conversation(),
      inboxes,
      meId: ME,
    })
    await flushPromises()
    expect(wrapper.find('[aria-label="Conversation with Casey"]').exists()).toBe(true)
  })
})

describe('ChatThread of a conversation that is not for writing', () => {
  it('is read only when it is assigned to someone else', async () => {
    const { wrapper } = await mountThread({ assignedAgentUserId: 'u-other' })
    expect(wrapper.text()).toContain('This chat is not assigned to you.')
    expect(wrapper.text()).toContain('Open')
    expect(reply(wrapper).box.exists()).toBe(false)
    expect(wrapper.findAll('button').map((b) => b.text())).not.toContain('Transfer')
  })

  it('does not move the read cursor of someone else’s conversation', async () => {
    const { cursor } = await mountThread({ assignedAgentUserId: 'u-other' })
    await flushPromises()
    expect(cursor).not.toHaveBeenCalled()
  })

  it('says a closed conversation is closed and offers no reply', async () => {
    const { wrapper } = await mountThread({ lifecycle: 'CLOSED', closedAt: 2_000 })
    expect(wrapper.text()).toContain('This chat is closed.')
    expect(wrapper.text()).toContain('Closed')
    expect(reply(wrapper).box.exists()).toBe(false)
  })
})
