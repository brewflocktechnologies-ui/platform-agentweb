import { QueryClient } from '@tanstack/vue-query'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { ref, type Ref } from 'vue'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { RealtimeEvent } from '@/realtime/events'
import type { RealtimeState } from '@/realtime/connection'
import { useRealtime } from '@/realtime/useRealtime'
import { useTenantStore } from '@/stores/tenant'
import { mountPanel } from './dialog-helper'
import { fakeShell } from './shell-helper'

interface Deps {
  isFinal?: (e: unknown) => boolean
  onState: (s: RealtimeState) => void
  onEvent: (e: RealtimeEvent) => void
}
const fake = vi.hoisted(() => ({
  made: [] as Array<{ deps: unknown; start: () => void; stop: () => void }>,
}))
vi.mock('@/realtime/connection', () => ({
  socketTransport: vi.fn(),
  createRealtime: (deps: unknown) => {
    const rt = { deps, start: vi.fn(), stop: vi.fn() }
    fake.made.push(rt)
    return rt
  },
}))
const typing = vi.hoisted(() => ({ setTyping: vi.fn(), clearTyping: vi.fn() }))
vi.mock('@/realtime/typing', () => typing)

const deps = (i = fake.made.length - 1) => fake.made[i]!.deps as Deps
const event = (over: Partial<RealtimeEvent> = {}): RealtimeEvent => ({
  eventId: `e-${Math.random()}`,
  type: 'queue.changed',
  ...over,
})

/** A screen that holds the live connection while `enabled` is true. */
const screen = (enabled: Ref<boolean> | boolean = true) => ({
  setup() {
    useRealtime(enabled)
    return () => null
  },
})

let invalidated: MockInstance<QueryClient['invalidateQueries']>
beforeEach(() => {
  fake.made.length = 0
  typing.setTyping.mockClear()
  typing.clearTyping.mockClear()
  invalidated = vi.spyOn(QueryClient.prototype, 'invalidateQueries')
  fakeShell({ role: 'OWNER' })
})
afterEach(() => {
  vi.useRealTimers()
  setActiveTenant(null)
  vi.restoreAllMocks()
})
const keys = () =>
  invalidated.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey: unknown }).queryKey))

describe('useRealtime', () => {
  it('opens one connection for the active tenant and shares it between screens', async () => {
    const first = await mountPanel(screen())
    await flushPromises()
    const second = await mountPanel(screen())
    await flushPromises()
    expect(fake.made).toHaveLength(1)
    expect(fake.made[0]!.start).toHaveBeenCalledTimes(1)
    first.unmount()
    expect((fake.made[0] as { stop: () => void }).stop).not.toHaveBeenCalled()
    second.unmount()
    expect((fake.made[0] as { stop: () => void }).stop).toHaveBeenCalledTimes(1)
  })

  it('opens nothing while disabled, and opens or closes as that changes', async () => {
    const enabled = ref(false)
    const wrapper = await mountPanel(screen(enabled))
    await flushPromises()
    expect(fake.made).toHaveLength(0)
    enabled.value = true
    await flushPromises()
    expect(fake.made).toHaveLength(1)
    enabled.value = false
    await flushPromises()
    expect(fake.made[0]!.stop).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('opens nothing for a person in no tenant', async () => {
    fakeShell({ role: null })
    const wrapper = await mountPanel(screen())
    await flushPromises()
    expect(fake.made).toHaveLength(0)
    wrapper.unmount()
  })

  it('closes the connection and opens another when the tenant changes', async () => {
    vi.spyOn(api, 'listMyTenants').mockResolvedValue([
      { tenantId: 't-acme', tenantKey: 'a', name: 'Acme', status: 'ACTIVE', role: 'OWNER' },
      { tenantId: 't-b', tenantKey: 'b', name: 'Bolt', status: 'ACTIVE', role: 'OWNER' },
    ])
    const wrapper = await mountPanel(screen())
    await flushPromises()
    expect(fake.made).toHaveLength(1)
    useTenantStore().select('t-b')
    await flushPromises()
    expect(fake.made[0]!.stop).toHaveBeenCalledTimes(1)
    expect(fake.made).toHaveLength(2)
    wrapper.unmount()
  })

  it('treats a missing, refused or not set up connection as final, and others as worth retrying', async () => {
    const wrapper = await mountPanel(screen())
    await flushPromises()
    const { isFinal } = deps()
    for (const status of [403, 404, 503]) expect(isFinal!(new ApiError(status, 'x'))).toBe(true)
    expect(isFinal!(new ApiError(500, 'x'))).toBe(false)
    expect(isFinal!(new Error('network'))).toBe(false)
    wrapper.unmount()
  })

  it('refreshes the chat queries when it goes live, and again when it leaves live', async () => {
    const wrapper = await mountPanel(screen())
    await flushPromises()
    invalidated.mockClear()
    deps().onState('connecting')
    expect(invalidated).not.toHaveBeenCalled()
    deps().onState('live')
    expect(keys().some((k) => k.includes('chatwork'))).toBe(true)
    expect(keys().some((k) => k.includes('chatsupervise'))).toBe(true)
    invalidated.mockClear()
    deps().onState('live')
    expect(invalidated).not.toHaveBeenCalled()
    deps().onState('down')
    expect(invalidated).toHaveBeenCalled()
    wrapper.unmount()
  })

  it('asks for the data once per burst of events', async () => {
    const wrapper = await mountPanel(screen())
    await flushPromises()
    invalidated.mockClear()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    deps().onEvent(event())
    deps().onEvent(event())
    deps().onEvent(event())
    expect(invalidated).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(250)
    expect(invalidated).toHaveBeenCalledTimes(2) // chatwork and chatsupervise, once
    deps().onEvent(event())
    await vi.advanceTimersByTimeAsync(250)
    expect(invalidated).toHaveBeenCalledTimes(4)
    wrapper.unmount()
  })

  it('keeps typing out of the queries', async () => {
    const wrapper = await mountPanel(screen())
    await flushPromises()
    invalidated.mockClear()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    deps().onEvent(event({ type: 'typing', conversationId: 'c-1', typing: true }))
    deps().onEvent(event({ type: 'typing', conversationId: 'c-1', typing: false }))
    deps().onEvent(event({ type: 'typing', typing: true })) // no conversation: ignored
    deps().onEvent(event({ type: 'typing', conversationId: 'c-1' })) // no state: ignored
    await vi.advanceTimersByTimeAsync(250)
    expect(typing.setTyping.mock.calls).toEqual([
      ['c-1', true],
      ['c-1', false],
    ])
    expect(invalidated).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('ends "is typing" when a message arrives, and still refreshes', async () => {
    const wrapper = await mountPanel(screen())
    await flushPromises()
    invalidated.mockClear()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    deps().onEvent(event({ type: 'message.created', conversationId: 'c-9' }))
    deps().onEvent(event({ type: 'message.created' })) // no conversation: nothing to clear
    expect(typing.clearTyping.mock.calls).toEqual([['c-9']])
    await vi.advanceTimersByTimeAsync(250)
    expect(invalidated).toHaveBeenCalled()
    wrapper.unmount()
  })

  it('drops a pending refresh when the last screen leaves', async () => {
    const wrapper = await mountPanel(screen())
    await flushPromises()
    invalidated.mockClear()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    deps().onEvent(event())
    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(500)
    expect(invalidated).not.toHaveBeenCalled()
  })
})
