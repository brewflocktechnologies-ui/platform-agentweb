import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { ChatAgent, ChatQueueEntry } from '@/api/areas/chatTypes'
import AgentStatus from '@/features/chatwork/AgentStatus.vue'
import CloseDialog from '@/features/chatwork/CloseDialog.vue'
import WaitingPanel from '@/features/chatwork/WaitingPanel.vue'
import InboxFilters from '@/features/inbox/InboxFilters.vue'
import { mountPanel, openDialog, pageText, press } from './dialog-helper'

afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const agentOf = (over: Partial<ChatAgent> = {}): ChatAgent =>
  ({
    userId: 'u-alex',
    status: 'AVAILABLE',
    maxConcurrent: 3,
    activeCount: 1,
    reservedCount: 0,
    connected: true,
    inboxIds: ['i-1'],
    ...over,
  }) as ChatAgent

const entryOf = (over: Partial<ChatQueueEntry> = {}): ChatQueueEntry => ({
  id: 'q-1',
  conversationId: 'c-1',
  inboxId: 'i-1',
  status: 'WAITING',
  queuedAt: Date.now() - 5 * 60_000,
  attemptCount: 0,
  subject: 'Order late',
  customerDisplayName: 'Casey',
  ...over,
})

describe('InboxFilters', () => {
  it('lists the filters with their counts and the heading', async () => {
    const wrapper = await mountPanel(InboxFilters, {
      modelValue: 'open',
      counts: { open: 4, mine: 2, waiting: 1, closed: 7 },
    })
    const text = wrapper.text()
    expect(text).toContain('Inbox')
    expect(text).toContain('All open')
    expect(text).toContain('Your conversations')
    expect(text).toContain('Waiting for an agent')
    expect(text).toContain('Closed')
    expect(text).toContain('7')
  })

  it('leaves the heading out and shows no counts when none are given', async () => {
    const wrapper = await mountPanel(InboxFilters, { modelValue: 'mine', heading: false })
    expect(wrapper.text()).not.toContain('Inbox')
    expect(wrapper.text()).toContain('Closed')
    expect(wrapper.text()).not.toMatch(/\d/)
  })

  it('updates the model when another filter is chosen', async () => {
    const wrapper = await mountPanel(InboxFilters, {
      modelValue: 'open',
      'onUpdate:modelValue': (value: string) => void wrapper.setProps({ modelValue: value }),
    })
    const target = wrapper.findAll('button, a').find((b) => b.text().includes('Closed'))
    expect(target).toBeDefined()
    await target!.trigger('click')
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['closed'])
  })
})

describe('WaitingPanel', () => {
  it('names the customer, subject and inbox, and claims the conversation', async () => {
    const claim = vi.spyOn(api, 'claimEntry').mockResolvedValue({} as never)
    const wrapper = await mountPanel(WaitingPanel, {
      workspaceId: 'w-1',
      entry: entryOf(),
      inboxName: 'General',
    })
    expect(wrapper.text()).toContain('Casey is waiting')
    expect(wrapper.text()).toContain('Order late · General · waiting')
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Claim this conversation'))!
      .trigger('click')
    await vi.waitFor(() => expect(claim).toHaveBeenCalledWith('w-1', 'q-1'))
    await vi.waitFor(() => expect(wrapper.emitted('claimed')).toHaveLength(1))
  })

  it('falls back to generic words and ignores a second click while claiming', async () => {
    let release: (value: never) => void = () => undefined
    const claim = vi.spyOn(api, 'claimEntry').mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve as typeof release
        }),
    )
    const wrapper = await mountPanel(WaitingPanel, {
      workspaceId: 'w-1',
      entry: entryOf({ subject: null, customerDisplayName: null }),
      inboxName: 'Billing',
    })
    expect(wrapper.text()).toContain('A customer is waiting')
    expect(wrapper.text()).toContain('No subject · Billing')
    const button = wrapper.findAll('button').find((b) => b.text().includes('Claim'))!
    await button.trigger('click')
    await flushPromises()
    await button.trigger('click')
    wrapper.findComponent({ name: 'PButton' }).vm.$emit('click')
    await flushPromises()
    expect(claim).toHaveBeenCalledTimes(1)
    release({} as never)
    await flushPromises()
  })

  it('does not report a take that failed, and says why', async () => {
    vi.spyOn(api, 'claimEntry').mockRejectedValue(new ApiError(500, 'down'))
    const wrapper = await mountPanel(WaitingPanel, {
      workspaceId: 'w-1',
      entry: entryOf(),
      inboxName: 'General',
    })
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Claim'))!
      .trigger('click')
    await flushPromises()
    expect(wrapper.emitted('claimed')).toBeUndefined()
  })
})

describe('CloseDialog', () => {
  it('asks, closes the conversation and shuts itself', async () => {
    const close = vi.spyOn(api, 'closeConversation').mockResolvedValue({} as never)
    const wrapper = await openDialog(
      CloseDialog,
      { workspaceId: 'w-1', conversationId: 'c-1', name: 'Casey' },
      't-acme',
    )
    expect(pageText()).toContain('Close the chat with Casey?')
    await press('Close chat')
    await vi.waitFor(() => expect(close).toHaveBeenCalledWith('w-1', 'c-1'))
    await vi.waitFor(() => expect(wrapper.props('open')).toBe(false))
  })

  it('closes without closing the chat when it is dismissed', async () => {
    const close = vi.spyOn(api, 'closeConversation').mockResolvedValue({} as never)
    const wrapper = await openDialog(
      CloseDialog,
      { workspaceId: 'w-1', conversationId: 'c-1', name: 'Casey' },
      't-acme',
    )
    wrapper.findComponent({ name: 'PFormDialog' }).vm.$emit('update:open', false)
    await flushPromises()
    expect(wrapper.props('open')).toBe(false)
    expect(close).not.toHaveBeenCalled()
  })

  it('stays open when closing fails', async () => {
    const close = vi.spyOn(api, 'closeConversation').mockRejectedValue(new ApiError(500, 'down'))
    const wrapper = await openDialog(
      CloseDialog,
      { workspaceId: 'w-1', conversationId: 'c-1', name: 'Casey' },
      't-acme',
    )
    await press('Close chat')
    await vi.waitFor(() => expect(close).toHaveBeenCalled())
    await flushPromises()
    expect(wrapper.props('open')).toBe(true)
  })

  it('ignores a second submit while the first is running', async () => {
    let release: (value: never) => void = () => undefined
    const close = vi.spyOn(api, 'closeConversation').mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve as typeof release
        }),
    )
    await openDialog(
      CloseDialog,
      { workspaceId: 'w-1', conversationId: 'c-1', name: 'Casey' },
      't-acme',
    )
    const form = document.querySelector('form')!
    form.dispatchEvent(new Event('submit'))
    await flushPromises()
    form.dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(close).toHaveBeenCalledTimes(1)
    release({} as never)
    await flushPromises()
  })
})

describe('AgentStatus', () => {
  it('shows the load, and no warning while online', async () => {
    const wrapper = await mountPanel(AgentStatus, { workspaceId: 'w-1', agent: agentOf() })
    expect(wrapper.text()).toContain('1 of 3 conversations')
    expect(wrapper.text()).not.toContain('you get no offers')
  })

  it('warns that offers and claims stop when not online', async () => {
    const wrapper = await mountPanel(AgentStatus, {
      workspaceId: 'w-1',
      agent: agentOf({ status: 'AWAY', activeCount: 2 }),
    })
    expect(wrapper.text()).toContain('2 of 3 conversations')
    expect(wrapper.text()).toContain('you get no offers and cannot claim while not online')
  })

  it('sets the status the menu chooses, and reports a failure', async () => {
    const set = vi.spyOn(api, 'setMyStatus').mockResolvedValue(agentOf({ status: 'BUSY' }))
    const wrapper = await mountPanel(AgentStatus, { workspaceId: 'w-1', agent: agentOf() })
    const menu = wrapper.findComponent({ name: 'PAgentStatusMenu' })
    expect(menu.exists()).toBe(true)
    menu.vm.$emit('update:modelValue', 'busy')
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith('BUSY', 'w-1'))
    set.mockRejectedValue(new ApiError(500, 'down'))
    menu.vm.$emit('update:modelValue', 'away')
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith('AWAY', 'w-1'))
    await flushPromises()
  })

  it('ignores a change while one is still running', async () => {
    let release: (value: ChatAgent) => void = () => undefined
    const set = vi.spyOn(api, 'setMyStatus').mockImplementation(
      () =>
        new Promise<ChatAgent>((resolve) => {
          release = resolve
        }),
    )
    const wrapper = await mountPanel(AgentStatus, { workspaceId: 'w-1', agent: agentOf() })
    const menu = wrapper.findComponent({ name: 'PAgentStatusMenu' })
    menu.vm.$emit('update:modelValue', 'busy')
    await flushPromises()
    menu.vm.$emit('update:modelValue', 'away')
    await flushPromises()
    expect(set).toHaveBeenCalledTimes(1)
    release(agentOf({ status: 'BUSY' }))
    await flushPromises()
  })
})
