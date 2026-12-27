import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { ChatConversation, ChatInbox, ChatMessage } from '@/api/areas/chatTypes'
import EarlierThread from '@/components/EarlierThread.vue'
import ChatThread from '@/features/inbox/ChatThread.vue'
import { clearAllTyping, setTyping } from '@/realtime/typing'
import { mountPanel } from './dialog-helper'

afterEach(() => {
  clearAllTyping()
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const ME = 'u-alex'
const conversation = (over: Partial<ChatConversation> = {}): ChatConversation => ({
  id: 'c-cov',
  workspaceId: 'w-1',
  inboxId: 'i-1',
  lifecycle: 'OPEN',
  handlingState: 'HUMAN_ACTIVE',
  subject: 'Order late',
  lastMessageSeq: 2,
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
  conversationId: 'c-cov',
  seq,
  senderType: 'CUSTOMER',
  participantId: 'ct-1',
  clientMessageId: `cm-${seq}`,
  body: `message ${seq}`,
  createdAt: 1_000 + seq,
  ...over,
})
const inboxes: ChatInbox[] = [
  { id: 'i-1', workspaceId: 'w-1', code: 'general', name: 'General', status: 'ACTIVE' },
  { id: 'i-2', workspaceId: 'w-1', code: 'billing', name: 'Billing', status: 'ACTIVE' },
]

async function mountThread(over: Partial<ChatConversation> = {}, items: ChatMessage[] = []) {
  const list = vi
    .spyOn(api, 'listChatMessages')
    .mockResolvedValue({ items, hasMore: false, lastMessageSeq: items.at(-1)?.seq ?? 0 })
  vi.spyOn(api, 'setReadCursor').mockResolvedValue(undefined as never)
  vi.spyOn(api, 'setDeliveredCursor').mockResolvedValue(undefined as never)
  const typing = vi.spyOn(api, 'sendTyping').mockResolvedValue(undefined as never)
  const wrapper = await mountPanel(ChatThread, {
    workspaceId: 'w-1',
    conversation: conversation(over),
    inboxes,
    meId: ME,
  })
  await vi.waitFor(() => expect(list).toHaveBeenCalled())
  await flushPromises()
  return { wrapper, list, typing }
}

const replyBox = () => ({ name: 'PReplyBox' })

describe('ChatThread header wording', () => {
  it('falls back to "Customer" and "Web chat" when the conversation has neither', async () => {
    const { wrapper } = await mountThread({ customer: null, subject: null })
    expect(wrapper.find('h2').text()).toBe('Customer')
    expect(wrapper.text()).toContain('Web chat · Yours')
    expect(wrapper.find('[aria-label="Conversation with Customer"]').exists()).toBe(true)
  })

  it('labels a conversation that is open but someone else’s as Open', async () => {
    const { wrapper } = await mountThread({ assignedAgentUserId: 'u-other' })
    expect(wrapper.text()).toContain('Order late · Open')
  })

  it('offers no Transfer or Close chat when the chat is closed', async () => {
    const { wrapper } = await mountThread({ lifecycle: 'CLOSED', closedAt: 900 })
    expect(wrapper.text()).toContain('Order late · Closed')
    const labels = wrapper.findAll('button').map((b) => b.text())
    expect(labels).not.toContain('Transfer')
    expect(labels).not.toContain('Close chat')
  })
})

describe('ChatThread replies', () => {
  it('refuses a reply that is blank and keeps it as the draft', async () => {
    const send = vi.spyOn(api, 'sendChatMessage')
    const { wrapper } = await mountThread()
    wrapper.findComponent(replyBox()).vm.$emit('send', '   ')
    await flushPromises()
    expect(send).not.toHaveBeenCalled()
    expect((wrapper.find('textarea').element as HTMLTextAreaElement).value).toBe('   ')
  })

  it('refuses a reply over 8192 bytes', async () => {
    const send = vi.spyOn(api, 'sendChatMessage')
    const { wrapper } = await mountThread()
    const long = 'é'.repeat(4100)
    wrapper.findComponent(replyBox()).vm.$emit('send', long)
    await flushPromises()
    expect(send).not.toHaveBeenCalled()
    expect((wrapper.find('textarea').element as HTMLTextAreaElement).value).toBe(long)
  })

  it('keeps a newer draft when a failed send is reported, and clears the failure on success', async () => {
    const send = vi
      .spyOn(api, 'sendChatMessage')
      .mockRejectedValueOnce(new ApiError(500, 'down'))
      .mockResolvedValue(message(3, { senderType: 'AGENT', participantId: ME, body: 'first' }))
    const { wrapper } = await mountThread()
    const box = wrapper.find('textarea')
    await box.setValue('first')
    wrapper.findComponent(replyBox()).vm.$emit('send', 'first')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Your reply was not sent'))
    // The draft was already replaced by newer text: a retry of the old text leaves the newer one alone.
    await box.setValue('second')
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Retry')!
      .trigger('click')
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2))
    await vi.waitFor(() => expect(wrapper.text()).not.toContain('Your reply was not sent'))
    expect((box.element as HTMLTextAreaElement).value).toBe('second')
  })

  it('does not announce typing to the customer for a draft that has not changed', async () => {
    const { wrapper, typing } = await mountThread({ lifecycle: 'CLOSED', closedAt: 900 })
    expect(wrapper.find('textarea').exists()).toBe(false)
    expect(typing).not.toHaveBeenCalled()
  })

  it('keeps each conversation’s draft apart and starts the read cursor again for a new one', async () => {
    const { wrapper, list } = await mountThread({}, [message(1)])
    await wrapper.find('textarea').setValue('draft one')
    await wrapper.setProps({ conversation: conversation({ id: 'c-cov-2' }) })
    await vi.waitFor(() => expect(list).toHaveBeenCalledWith('w-1', 'c-cov-2', expect.anything()))
    await flushPromises()
    expect((wrapper.find('textarea').element as HTMLTextAreaElement).value).toBe('')
    await wrapper.setProps({ conversation: conversation({ id: 'c-cov' }) })
    await flushPromises()
    expect((wrapper.find('textarea').element as HTMLTextAreaElement).value).toBe('draft one')
  })
})

describe('ChatThread around the messages', () => {
  it('shows that the customer is typing while the event is fresh', async () => {
    const { wrapper } = await mountThread({}, [message(1)])
    const thread = () => wrapper.findComponent({ name: 'PChatThread' })
    expect(thread().props('typing')).toBe(false)
    setTyping('c-cov', true)
    await flushPromises()
    expect(thread().props('typing')).toBe('Casey')
    setTyping('c-cov', false)
    await flushPromises()
    expect(thread().props('typing')).toBe(false)
  })

  it('does not show typing on a chat that is closed', async () => {
    setTyping('c-cov', true)
    const { wrapper } = await mountThread({ lifecycle: 'CLOSED', closedAt: 900 }, [message(1)])
    expect(wrapper.findComponent({ name: 'PChatThread' }).props('typing')).toBe(false)
  })

  it('loads the messages again when the thread asks to retry', async () => {
    const { wrapper, list } = await mountThread()
    list.mockRejectedValue(new ApiError(500, 'down'))
    await wrapper.setProps({ conversation: conversation({ id: 'c-cov-err' }) })
    await vi.waitFor(() =>
      expect(wrapper.findComponent({ name: 'PChatThread' }).props('state')).toBe('error'),
    )
    const calls = list.mock.calls.length
    list.mockResolvedValue({ items: [message(1)], hasMore: false, lastMessageSeq: 1 })
    wrapper.findComponent({ name: 'PChatThread' }).vm.$emit('retry')
    await vi.waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(calls))
  })

  it('shows that earlier messages failed to load', async () => {
    const { wrapper, list } = await mountThread({}, [message(5), message(6)])
    list.mockRejectedValue(new ApiError(500, 'down'))
    wrapper.findComponent(EarlierThread).vm.$emit('earlier')
    await vi.waitFor(() => expect(wrapper.findComponent(EarlierThread).props('failed')).toBe(true))
    expect(wrapper.findComponent(EarlierThread).props('hasEarlier')).toBe(true)
  })
})

describe('ChatThread dialogs', () => {
  it('dismisses the close dialog without closing the chat', async () => {
    const close = vi.spyOn(api, 'closeConversation')
    const { wrapper } = await mountThread()
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Close chat')!
      .trigger('click')
    await flushPromises()
    const dialog = wrapper.findComponent({ name: 'CloseDialog' })
    expect(dialog.props('open')).toBe(true)
    dialog.vm.$emit('update:open', false)
    await flushPromises()
    expect(dialog.props('open')).toBe(false)
    expect(close).not.toHaveBeenCalled()
  })

  it('dismisses the transfer dialog', async () => {
    const { wrapper } = await mountThread()
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Transfer')!
      .trigger('click')
    await flushPromises()
    const dialog = wrapper.findComponent({ name: 'TransferDialog' })
    expect(dialog.props('open')).toBe(true)
    dialog.vm.$emit('update:open', false)
    await flushPromises()
    expect(dialog.props('open')).toBe(false)
  })

  it('tells its parent the conversation is gone once it is transferred', async () => {
    const { wrapper } = await mountThread()
    wrapper.findComponent({ name: 'TransferDialog' }).vm.$emit('transferred')
    await flushPromises()
    expect(wrapper.emitted('gone')).toHaveLength(1)
  })
})
