import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { config, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, type Component, type FunctionalComponent } from 'vue'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { ChatConversation, ChatQueueEntry } from '@/api/areas/chatTypes'
import InboxWork from '@/features/inbox/InboxWork.vue'
import { useTenantStore } from '@/stores/tenant'
import { mountPanel } from './dialog-helper'

const setupPlugins = config.global.plugins
const isRouter = (p: unknown) => !!p && typeof p === 'object' && 'push' in p && 'resolve' in p

afterEach(() => {
  config.global.plugins = setupPlugins
  Reflect.deleteProperty(window, 'matchMedia')
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const ME = 'u-alex'
const agentOf = (over: Record<string, unknown> = {}) =>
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
const waitingEntry = (conversationId: string, name: string, inboxId = 'i-1'): ChatQueueEntry => ({
  id: `q-${conversationId}`,
  conversationId,
  inboxId,
  status: 'WAITING',
  queuedAt: 500,
  attemptCount: 0,
  subject: `Subject of ${name}`,
  customerDisplayName: name,
})

/** jsdom has no `matchMedia`: `width` decides which of the inbox's two queries match. */
function screen(width: number) {
  const listeners = new Set<() => void>()
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => {
      const max = Number(/max-width:\s*(\d+)px/.exec(query)?.[1])
      return {
        matches: width <= max,
        addEventListener: (_: string, fn: () => void) => listeners.add(fn),
        removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
      }
    },
    configurable: true,
    writable: true,
  })
}

interface Fakes {
  agent?: unknown
  mine?: ChatConversation[] | Error
  queue?: ChatQueueEntry[]
  inboxes?: Array<{ id: string; name: string }>
}

function fake(fakes: Fakes = {}) {
  return {
    agent: vi.spyOn(api, 'getMyAgent').mockImplementation(async () => {
      if (fakes.agent instanceof Error) throw fakes.agent
      return (fakes.agent ?? agentOf()) as never
    }),
    mine: vi.spyOn(api, 'listMyConversations').mockImplementation(async () => {
      if (fakes.mine instanceof Error) throw fakes.mine
      return fakes.mine ?? []
    }),
    queue: vi.spyOn(api, 'listQueue').mockResolvedValue(fakes.queue ?? []),
    offers: vi.spyOn(api, 'listMyOffers').mockResolvedValue([]),
    inboxes: vi.spyOn(api, 'listInboxesForAgent').mockResolvedValue(
      (fakes.inboxes ?? [{ id: 'i-1', name: 'General' }]).map((i) => ({
        ...i,
        workspaceId: 'w-1',
        code: i.id,
        status: 'ACTIVE' as const,
      })),
    ),
    messages: vi
      .spyOn(api, 'listChatMessages')
      .mockResolvedValue({ items: [], hasMore: false, lastMessageSeq: 0 }),
    cursor: vi.spyOn(api, 'setReadCursor').mockResolvedValue(undefined as never),
    delivered: vi.spyOn(api, 'setDeliveredCursor').mockResolvedValue(undefined as never),
    detail: vi.spyOn(api, 'getConversation'),
  }
}

async function routerAt(path: string): Promise<Router> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/inbox/:id?', component: { template: '<div />' } },
      { path: '/:any(.*)*', component: { template: '<div />' } },
    ],
  })
  config.global.plugins = [router, ...setupPlugins.filter((p) => !isRouter(p))]
  await router.push(path)
  return router
}

async function mountInbox(fakes: Fakes = {}, path = '/inbox') {
  const spies = fake(fakes)
  const router = await routerAt(path)
  const wrapper = await mountPanel(InboxWork, { workspaceId: 'w-1' })
  await flushPromises()
  return { wrapper, router, ...spies }
}

const mine = [
  conversation('c-1', 'Casey', { lastMessageAt: 3_000 }),
  conversation('c-2', 'Robin', { lastMessageAt: 2_000 }),
]

describe('InboxWork loading states', () => {
  it('shows a loading status until the agent is known', async () => {
    const spies = fake()
    spies.agent.mockImplementation(() => new Promise(() => undefined))
    await routerAt('/inbox')
    const wrapper = await mountPanel(InboxWork, { workspaceId: 'w-1' })
    expect(wrapper.find('[role="status"]').text()).toContain('Loading your inbox')
  })

  it('shows a loading status for the conversations while they load', async () => {
    const spies = fake()
    spies.mine.mockImplementation(() => new Promise(() => undefined))
    await routerAt('/inbox')
    const wrapper = await mountPanel(InboxWork, { workspaceId: 'w-1' })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Loading your conversations'))
  })

  it('fails the first load when the conversations cannot be fetched', async () => {
    const { wrapper, mine: spy } = await mountInbox({ mine: new ApiError(500, 'down') })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Your inbox could not be loaded.'))
    spy.mockImplementation(async () => mine)
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Try again')!
      .trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Casey'))
  })
})

describe('InboxWork connection banner', () => {
  it('reports offline for a failing poller', async () => {
    fake({ mine })
    vi.spyOn(api, 'listMyOffers').mockRejectedValue(new ApiError(500, 'down'))
    await routerAt('/inbox')
    const wrapper = await mountPanel(InboxWork, { workspaceId: 'w-1' })
    await vi.waitFor(() =>
      expect(wrapper.findComponent({ name: 'PConnectionBanner' }).props('state')).toBe('offline'),
    )
  })

  it('reports reconnecting while a poller is retrying', async () => {
    fake({ mine })
    vi.spyOn(api, 'listMyOffers').mockRejectedValue(new ApiError(500, 'down'))
    await routerAt('/inbox')
    setActivePinia(createPinia())
    useTenantStore().select('t-acme')
    const client = new QueryClient({
      defaultOptions: { queries: { retry: 3, retryDelay: 600_000 } },
    })
    const wrapper = mount(InboxWork, {
      props: { workspaceId: 'w-1' },
      attachTo: document.body,
      global: {
        plugins: [[VueQueryPlugin, { queryClient: client }]],
        stubs: { PTimestamp, Tooltip: TooltipStub, UTooltip: TooltipStub },
      },
    })
    await vi.waitFor(() =>
      expect(wrapper.findComponent({ name: 'PConnectionBanner' }).props('state')).toBe(
        'reconnecting',
      ),
    )
    client.clear()
  })

  it('does not count a person who is not enrolled as a failure', async () => {
    const { wrapper } = await mountInbox({ agent: new ApiError(404, 'no', 'CHAT_NOT_FOUND') })
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain('You are not an agent of this workspace'),
    )
    expect(wrapper.findComponent({ name: 'PConnectionBanner' }).exists()).toBe(false)
  })
})

const PTimestamp: FunctionalComponent<{ value?: number }> = (props) =>
  h('time', String(props.value ?? 0))
const TooltipStub: Component = {
  setup:
    (_props, { slots }) =>
    () =>
      slots.default?.(),
}

describe('InboxWork list wording and filters', () => {
  const emptyTextFor = async (wrapper: Awaited<ReturnType<typeof mountInbox>>['wrapper']) => {
    const list = wrapper.findComponent({ name: 'ConversationList' })
    return list.props('emptyText')
  }

  it('says what an empty list means for each filter and for a search', async () => {
    const { wrapper } = await mountInbox({ mine: [] })
    await vi.waitFor(() =>
      expect(wrapper.findComponent({ name: 'ConversationList' }).exists()).toBe(true),
    )
    const list = () => wrapper.findComponent({ name: 'ConversationList' })
    expect(await emptyTextFor(wrapper)).toBe('Nothing open right now.')
    list().vm.$emit('update:filter', 'mine')
    await flushPromises()
    expect(await emptyTextFor(wrapper)).toBe('You have no open conversations.')
    list().vm.$emit('update:filter', 'waiting')
    await flushPromises()
    expect(await emptyTextFor(wrapper)).toBe('No one is waiting.')
    list().vm.$emit('update:filter', 'closed')
    await flushPromises()
    expect(await emptyTextFor(wrapper)).toBe('You have not closed any conversations.')
    expect(list().props('title')).toBe('Closed')
    list().vm.$emit('update:search', ' zed ')
    await flushPromises()
    expect(await emptyTextFor(wrapper)).toBe('No customers match your search.')
  })

  it('shows the filter column beside the list on a wide screen, and picks a filter from it', async () => {
    screen(1600)
    const { wrapper } = await mountInbox({ mine })
    await vi.waitFor(() =>
      expect(wrapper.findComponent({ name: 'InboxFilters' }).exists()).toBe(true),
    )
    expect(wrapper.findComponent({ name: 'ConversationList' }).props('withFilters')).toBe(false)
    wrapper.findComponent({ name: 'InboxFilters' }).vm.$emit('update:modelValue', 'closed')
    await flushPromises()
    expect(wrapper.findComponent({ name: 'ConversationList' }).props('title')).toBe('Closed')
  })

  it('moves the filters into the list on a compact screen', async () => {
    screen(1100)
    const { wrapper } = await mountInbox({ mine })
    await vi.waitFor(() =>
      expect(wrapper.findComponent({ name: 'ConversationList' }).exists()).toBe(true),
    )
    expect(wrapper.findComponent({ name: 'InboxFilters' }).exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'ConversationList' }).props('withFilters')).toBe(true)
  })
})

describe('InboxWork routing', () => {
  it('opens the first conversation of the list when the address names none', async () => {
    const { router } = await mountInbox({ mine })
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/inbox/c-1'))
  })

  it('leaves the address alone outside the inbox', async () => {
    const { wrapper, router } = await mountInbox({ mine }, '/elsewhere')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Casey'))
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/elsewhere')
  })

  it('names an inbox it does not know as "an inbox" in the waiting panel', async () => {
    const { wrapper } = await mountInbox(
      { mine: [], queue: [waitingEntry('c-9', 'Taylor', 'i-1')], inboxes: [] },
      '/inbox/c-9',
    )
    await vi.waitFor(() => expect(wrapper.text()).toContain('Taylor is waiting'))
    expect(wrapper.text()).toContain('an inbox')
  })

  it('names the inbox of a waiting conversation', async () => {
    const { wrapper } = await mountInbox(
      { mine: [], queue: [waitingEntry('c-9', 'Taylor')] },
      '/inbox/c-9',
    )
    await vi.waitFor(() => expect(wrapper.text()).toContain('Taylor is waiting'))
    expect(wrapper.text()).toContain('Subject of Taylor · General')
  })

  it('goes back to the list when the thread says the conversation is gone', async () => {
    const { wrapper, router } = await mountInbox({ mine }, '/inbox/c-2')
    await vi.waitFor(() =>
      expect(wrapper.find('[aria-label="Conversation with Robin"]').exists()).toBe(true),
    )
    wrapper.findComponent({ name: 'ChatThread' }).vm.$emit('gone')
    await vi.waitFor(() => expect(router.currentRoute.value.path).not.toBe('/inbox/c-2'))
  })

  it('shows the list, not a thread, on a small screen with no conversation chosen', async () => {
    screen(500)
    const { wrapper, router } = await mountInbox({ mine })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Casey'))
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/inbox')
    expect(wrapper.find('.thread-back').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'PThreePaneLayout' }).props('single')).toBe('list')
  })

  it('sends a small screen with an unknown address back to the list', async () => {
    screen(500)
    const { router, detail } = await mountInbox({ mine: [] }, '/inbox/nope')
    detail.mockRejectedValue(new ApiError(404, 'no', 'CHAT_NOT_FOUND'))
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/inbox'))
  })
})

describe('InboxWork on a small screen', () => {
  it('shows the thread alone with a back button that holds the focus, and returns to the list link', async () => {
    screen(500)
    const { wrapper, router } = await mountInbox({ mine }, '/inbox')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Casey'))
    await router.push('/inbox/c-1')
    await vi.waitFor(() => expect(wrapper.find('.thread-back').exists()).toBe(true))
    expect(wrapper.findComponent({ name: 'PThreePaneLayout' }).props('single')).toBe('thread')
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(wrapper.find('.thread-back').element),
    )
    await router.push('/inbox')
    await vi.waitFor(() =>
      expect(wrapper.findComponent({ name: 'PThreePaneLayout' }).props('single')).toBe('list'),
    )
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(wrapper.find('a[href="/inbox/c-1"]').element),
    )
  })

  it('does not move the focus when nothing came before and nothing is chosen', async () => {
    screen(500)
    const { wrapper, router } = await mountInbox({ mine }, '/inbox')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Casey'))
    const before = document.activeElement
    await router.push('/inbox/')
    await flushPromises()
    expect(document.activeElement).toBe(before)
  })
})
