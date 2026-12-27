import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { ChatConversation, ChatInbox } from '@/api/areas/chatTypes'
import SuperviseConversations from '@/features/chatsupervise/SuperviseConversations.vue'
import { mountPanel } from './dialog-helper'

afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const WS = { workspaceId: 'w-1' }
const conversation = (id: string, over: Partial<ChatConversation> = {}) =>
  ({
    id,
    workspaceId: 'w-1',
    inboxId: 'i-1',
    lifecycle: 'OPEN',
    handlingState: 'QUEUED',
    subject: `Subject of ${id}`,
    lastMessageSeq: 2,
    lastMessageAt: 2_000,
    createdAt: 1_000,
    closedAt: null,
    closeReason: null,
    myLastReadSeq: 0,
    peerLastReadSeq: 0,
    peerLastDeliveredSeq: 0,
    version: 1,
    customer: { contactId: `ct-${id}`, displayName: `Customer ${id}` },
    assignedAgentUserId: null,
    ...over,
  }) as ChatConversation
const inboxes: ChatInbox[] = [
  { id: 'i-1', workspaceId: 'w-1', code: 'general', name: 'General', status: 'ACTIVE' },
  { id: 'i-2', workspaceId: 'w-1', code: 'billing', name: 'Billing', status: 'ACTIVE' },
]

function fake(items: ChatConversation[] = []) {
  vi.spyOn(api, 'listSupervisedInboxes').mockResolvedValue(inboxes)
  vi.spyOn(api, 'listUnitMembers').mockResolvedValue({ items: [] } as never)
  vi.spyOn(api, 'listTeam').mockResolvedValue({ items: [] } as never)
  return vi
    .spyOn(api, 'listWorkspaceConversations')
    .mockResolvedValue({ items, nextBeforeId: null })
}

const select = (wrapper: Awaited<ReturnType<typeof mountPanel>>, index: number) =>
  wrapper.findAllComponents({ name: 'PSelect' })[index]!

describe('SuperviseConversations filters and cells', () => {
  it('shows the current filters in the labels of the two selects', async () => {
    fake()
    const wrapper = await mountPanel(SuperviseConversations, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('No open conversations'))
    const labels = wrapper.findAll('[aria-label^="Show:"], [aria-label^="Inbox:"]')
    expect(labels.map((l) => l.attributes('aria-label'))).toEqual(
      expect.arrayContaining(['Show: Open', 'Inbox: All inboxes']),
    )
  })

  it('asks the server for closed conversations when the state filter changes', async () => {
    const list = fake()
    const wrapper = await mountPanel(SuperviseConversations, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('No open conversations'))
    select(wrapper, 0).vm.$emit('update:modelValue', 'CLOSED')
    await vi.waitFor(() => expect(wrapper.text()).toContain('No closed conversations'))
    expect(list).toHaveBeenLastCalledWith('w-1', expect.objectContaining({ lifecycle: 'CLOSED' }))
    expect(wrapper.find('[aria-label="Show: Closed"]').exists()).toBe(true)
  })

  it('narrows the list to one inbox, and back to all of them', async () => {
    const list = fake()
    const wrapper = await mountPanel(SuperviseConversations, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('No open conversations'))
    expect(list.mock.calls.at(-1)![1]?.inboxId).toBeUndefined()
    select(wrapper, 1).vm.$emit('update:modelValue', 'i-2')
    await vi.waitFor(() =>
      expect(list).toHaveBeenLastCalledWith('w-1', expect.objectContaining({ inboxId: 'i-2' })),
    )
    expect(wrapper.find('[aria-label="Inbox: Billing"]').exists()).toBe(true)
    select(wrapper, 1).vm.$emit('update:modelValue', 'all')
    await vi.waitFor(() => expect(list.mock.calls.at(-1)![1]?.inboxId).toBeUndefined())
  })

  it('falls back to plain words for a conversation with no customer, subject or time', async () => {
    fake([
      conversation('c-1', {
        customer: null,
        subject: null,
        lastMessageAt: null,
        inboxId: 'i-gone',
        handlingState: 'OFFERED',
      }),
    ])
    const wrapper = await mountPanel(SuperviseConversations, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Unknown customer'))
    const text = wrapper.text()
    expect(text).toContain('No subject')
    expect(text).toContain('Unknown inbox')
    expect(text).toContain('Offered')
    expect(text).toContain('1000')
    expect(wrapper.find('[aria-label="Open conversation from Unknown customer"]').exists()).toBe(
      true,
    )
  })

  it('marks a closed conversation as closed and shows when its last message was', async () => {
    fake([conversation('c-2', { lifecycle: 'CLOSED', closedAt: 3_000, lastMessageAt: 2_500 })])
    const wrapper = await mountPanel(SuperviseConversations, WS)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Customer c-2'))
    expect(wrapper.text()).toContain('Closed')
    expect(wrapper.text()).toContain('2500')
    expect(wrapper.find('.bf-badge-tertiary').exists()).toBe(true)
    await flushPromises()
  })
})
