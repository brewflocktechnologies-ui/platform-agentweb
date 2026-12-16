import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/errors'
import type { ChatRealtimeToken } from '@/api/areas/chatTypes'
import { createRealtime, type RealtimeState, type Transport } from '@/realtime/connection'
import { isSocketAddress, parseEvent, Seen } from '@/realtime/events'

const token = (
  endpoint = 'ws://api.platform.localhost/connection/websocket',
): ChatRealtimeToken => ({
  token: 't',
  expiresAt: 1,
  channels: [],
  endpoint,
})

describe('events', () => {
  it('keeps only well-formed events', () => {
    expect(
      parseEvent({ eventId: 'e1', type: 'message.created', conversationId: 'c1', seq: 4 }),
    ).toEqual({
      eventId: 'e1',
      type: 'message.created',
      conversationId: 'c1',
      seq: 4,
      messageId: undefined,
      inboxId: undefined,
      assignmentId: undefined,
    })
    for (const bad of [
      null,
      'x',
      {},
      { eventId: 'e' },
      { eventId: 'e', type: '<script>' },
      { eventId: 5, type: 'a' },
    ])
      expect(parseEvent(bad)).toBeNull()
  })

  it('shows an id once and forgets the oldest', () => {
    const seen = new Seen(2)
    expect(seen.fresh('a')).toBe(true)
    expect(seen.fresh('a')).toBe(false)
    seen.fresh('b')
    seen.fresh('c')
    expect(seen.fresh('a')).toBe(true)
  })

  it('dials only sockets', () => {
    expect(isSocketAddress('wss://x.example/connection/websocket', 'local:mock')).toBe(true)
    expect(isSocketAddress('ws://localhost:8000/connection/websocket', 'local:mock')).toBe(true)
    expect(isSocketAddress('local:mock', 'local:mock')).toBe(true)
    for (const bad of ['https://x.example', 'javascript:alert(1)', 'ws://', ''])
      expect(isSocketAddress(bad, 'local:mock')).toBe(false)
  })
})

describe('the connection', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  function setup(
    overrides: {
      fetchToken?: () => Promise<ChatRealtimeToken>
      isFinal?: (e: unknown) => boolean
    } = {},
  ) {
    const states: RealtimeState[] = []
    const events: string[] = []
    const transports: Array<{ handlers?: Parameters<Transport['start']>[0]; stopped: boolean }> = []
    const rt = createRealtime({
      fetchToken: overrides.fetchToken ?? (async () => token()),
      isFinal: overrides.isFinal,
      transportFor: () => {
        const t: (typeof transports)[number] = { stopped: false }
        transports.push(t)
        return {
          start: (h) => (t.handlers = h),
          stop: () => (t.stopped = true),
        }
      },
      onEvent: (e) => events.push(e.eventId),
      onState: (s) => states.push(s),
      retryAfterMs: 1000,
    })
    return { rt, states, events, transports }
  }

  it('goes live, passes each event once, and ignores junk', async () => {
    const { rt, states, events, transports } = setup()
    rt.start()
    await vi.advanceTimersByTimeAsync(0)
    transports[0]!.handlers!.onConnected()
    transports[0]!.handlers!.onData({ eventId: 'e1', type: 'message.created' })
    transports[0]!.handlers!.onData({ eventId: 'e1', type: 'message.created' })
    transports[0]!.handlers!.onData('junk')
    expect(states).toEqual(['connecting', 'live'])
    expect(events).toEqual(['e1'])
  })

  it('starts again with a fresh pass when the server ends the connection for good', async () => {
    const fetchToken = vi.fn(async () => token())
    const { rt, states, transports } = setup({ fetchToken })
    rt.start()
    await vi.advanceTimersByTimeAsync(0)
    transports[0]!.handlers!.onDisconnected(3500)
    expect(transports[0]!.stopped).toBe(true)
    expect(states.at(-1)).toBe('down')
    await vi.advanceTimersByTimeAsync(1000)
    expect(fetchToken).toHaveBeenCalledTimes(2)
    expect(transports).toHaveLength(2)
  })

  it('leaves a recoverable drop to the SDK and only says it is down', async () => {
    const { rt, states, transports } = setup()
    rt.start()
    await vi.advanceTimersByTimeAsync(0)
    transports[0]!.handlers!.onDisconnected(3000)
    expect(states.at(-1)).toBe('down')
    expect(transports[0]!.stopped).toBe(false)
  })

  it('refuses an address that is not a socket and tries again later', async () => {
    const fetchToken = vi.fn(async () => token('https://evil.example'))
    const { rt, states, transports } = setup({ fetchToken })
    rt.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(transports).toHaveLength(0)
    expect(states.at(-1)).toBe('down')
    await vi.advanceTimersByTimeAsync(1000)
    expect(fetchToken).toHaveBeenCalledTimes(2)
  })

  it('gives up quietly when the person is not an agent', async () => {
    const fetchToken = vi.fn(async (): Promise<ChatRealtimeToken> => {
      throw new ApiError(404, 'No', 'CHAT_NOT_FOUND')
    })
    const { rt, states } = setup({
      fetchToken,
      isFinal: (e) => e instanceof ApiError && e.status === 404,
    })
    rt.start()
    await vi.advanceTimersByTimeAsync(5000)
    expect(fetchToken).toHaveBeenCalledTimes(1)
    expect(states.at(-1)).toBe('off')
  })

  it('stops for good and drops late answers', async () => {
    const { rt, states, transports } = setup()
    rt.start()
    rt.stop()
    await vi.advanceTimersByTimeAsync(0)
    expect(transports).toHaveLength(0)
    expect(states.at(-1)).toBe('off')
  })
})

describe('refetching on the live state', () => {
  it('asks again when the socket (re)subscribes to live and when it leaves live', async () => {
    const { liveChanged } = await import('@/realtime/useRealtime')
    expect(liveChanged('connecting', 'live')).toBe(true)
    expect(liveChanged('down', 'live')).toBe(true)
    expect(liveChanged('live', 'down')).toBe(true)
    expect(liveChanged('off', 'connecting')).toBe(false)
    expect(liveChanged('live', 'live')).toBe(false)
  })
})

describe('polling while live', () => {
  it('asks rarely while events arrive and as usual when they do not', async () => {
    const { pollEvery, SAFETY_POLL_MS } = await import('@/realtime/useRealtime')
    expect(pollEvery(3000, true)).toBe(SAFETY_POLL_MS)
    expect(pollEvery(3000, false)).toBe(3000)
    expect(pollEvery(60_000, true)).toBe(60_000)
  })
})
