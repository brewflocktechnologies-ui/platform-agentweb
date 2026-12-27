import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatRealtimeToken } from '@/api/areas/chatTypes'
import { socketTransport } from '@/realtime/connection'

type Listener = (ctx: { code?: number; data?: unknown }) => void
const sdk = vi.hoisted(() => ({
  clients: [] as Array<{
    url: string
    options: { token: string; getToken: () => Promise<string> }
    listeners: Record<string, Listener>
    connect: () => void
    disconnect: () => void
  }>,
}))
vi.mock('centrifuge', () => ({
  Centrifuge: class {
    listeners: Record<string, Listener> = {}
    connect = vi.fn()
    disconnect = vi.fn()
    constructor(
      public url: string,
      public options: { token: string; getToken: () => Promise<string> },
    ) {
      sdk.clients.push(this)
    }
    on(name: string, fn: Listener) {
      this.listeners[name] = fn
    }
  },
}))

const token = (endpoint: string): ChatRealtimeToken => ({
  token: 'tok',
  expiresAt: 1,
  channels: [],
  endpoint,
})
const handlers = () => ({
  onConnected: vi.fn(),
  onDisconnected: vi.fn(),
  onData: vi.fn(),
})

beforeEach(() => {
  sdk.clients.length = 0
})
afterEach(() => vi.restoreAllMocks())

describe('socketTransport', () => {
  it('dials the endpoint with the token and a way to get a fresh one, and connects', () => {
    const getToken = vi.fn(async () => 'fresh')
    const t = socketTransport(token('wss://live.example/connection/websocket'), getToken)
    t.start(handlers())
    const client = sdk.clients[0]!
    expect(client.url).toBe('wss://live.example/connection/websocket')
    expect(client.options.token).toBe('tok')
    expect(client.options.getToken).toBe(getToken)
    expect(client.connect).toHaveBeenCalledTimes(1)
  })

  it('reports connection, disconnection, reconnecting and publications', () => {
    const t = socketTransport(token('wss://live.example/x'), async () => 't')
    const h = handlers()
    t.start(h)
    const { listeners } = sdk.clients[0]!
    listeners.connected!({})
    expect(h.onConnected).toHaveBeenCalledTimes(1)
    listeners.disconnected!({ code: 3500 })
    expect(h.onDisconnected).toHaveBeenLastCalledWith(3500)
    listeners.connecting!({})
    expect(h.onDisconnected).toHaveBeenLastCalledWith(0)
    listeners.publication!({ data: { eventId: 'e1' } })
    expect(h.onData).toHaveBeenCalledWith({ eventId: 'e1' })
  })

  it('disconnects when stopped, and stopping twice does nothing more', () => {
    const t = socketTransport(token('wss://live.example/x'), async () => 't')
    t.start(handlers())
    const client = sdk.clients[0]!
    t.stop()
    t.stop()
    expect(client.disconnect).toHaveBeenCalledTimes(1)
  })

  it('stopping before it started does nothing', () => {
    const t = socketTransport(token('wss://live.example/x'), async () => 't')
    expect(() => t.stop()).not.toThrow()
    expect(sdk.clients).toHaveLength(0)
  })

  it('uses the in-page bus, not a socket, for the mock endpoint', async () => {
    const { LOCAL_ENDPOINT } = await import('@/api/mock/localBus')
    const t = socketTransport(token(LOCAL_ENDPOINT), async () => 't')
    const h = handlers()
    t.start(h)
    await Promise.resolve()
    expect(h.onConnected).toHaveBeenCalledTimes(1)
    expect(sdk.clients).toHaveLength(0)
    t.stop()
  })
})
