import { Centrifuge } from 'centrifuge'
import type { ChatRealtimeToken } from '@/api/areas/chatTypes'
import { listenLocal, LOCAL_ENDPOINT } from '@/api/mock/localBus'
import { isSocketAddress, parseEvent, Seen, type RealtimeEvent } from './events'

export type RealtimeState = 'off' | 'connecting' | 'live' | 'down'

/** What the adapter needs from a transport: start, stop, and what it reports. */
export interface Transport {
  start(handlers: {
    onConnected(): void
    onDisconnected(code: number): void
    onData(data: unknown): void
  }): void
  stop(): void
}

export interface RealtimeDeps {
  fetchToken(): Promise<ChatRealtimeToken>
  /** One transport per token; the real one reads `getToken` again when its pass runs out. */
  transportFor(token: ChatRealtimeToken, getToken: () => Promise<string>): Transport
  onEvent(event: RealtimeEvent): void
  onState(state: RealtimeState): void
  /** A failure that will not mend by itself (not an agent, no access): stay on polling and stop trying. */
  isFinal?(error: unknown): boolean
  /** Waits before starting again after a failure. */
  retryAfterMs?: number
}

/**
 * The one place that holds a live-update connection. Events are validated and de-duplicated; a failure leaves the
 * screens on polling (state `down`) and the connection starts again with a fresh pass. Components never see it.
 */
export function createRealtime(deps: RealtimeDeps) {
  const seen = new Seen()
  let transport: Transport | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = false
  let generation = 0

  const retryMs = deps.retryAfterMs ?? 15_000

  function retry(mine: number) {
    if (!running || mine !== generation) return
    transport?.stop()
    transport = null
    deps.onState('down')
    clearTimeout(timer)
    timer = setTimeout(() => void begin(), retryMs)
  }

  async function begin() {
    const mine = ++generation
    deps.onState('connecting')
    try {
      const token = await deps.fetchToken()
      if (!running || mine !== generation) return
      if (!isSocketAddress(token.endpoint, LOCAL_ENDPOINT)) throw new Error('not a socket address')
      const next = deps.transportFor(token, async () => (await deps.fetchToken()).token)
      transport = next
      next.start({
        onConnected: () => mine === generation && deps.onState('live'),
        // 3500 and up: the server will not let this connection come back by itself, so start again.
        onDisconnected: (code) =>
          code >= 3500 ? retry(mine) : mine === generation && deps.onState('down'),
        onData: (data) => {
          const event = parseEvent(data)
          if (event && seen.fresh(event.eventId)) deps.onEvent(event)
        },
      })
    } catch (error) {
      if (deps.isFinal?.(error)) {
        running = false
        deps.onState('off')
        return
      }
      retry(mine)
    }
  }

  return {
    start() {
      if (running) return
      running = true
      void begin()
    },
    stop() {
      running = false
      generation++
      clearTimeout(timer)
      transport?.stop()
      transport = null
      deps.onState('off')
    },
  }
}

/** The WebSocket transport (Centrifugo's own SDK), or the mock's in-page bus. */
export function socketTransport(
  token: ChatRealtimeToken,
  getToken: () => Promise<string>,
): Transport {
  if (token.endpoint === LOCAL_ENDPOINT) {
    let stop: (() => void) | undefined
    return {
      start: (h) => {
        stop = listenLocal(h.onData)
        queueMicrotask(h.onConnected)
      },
      stop: () => stop?.(),
    }
  }
  let client: Centrifuge | undefined
  return {
    start(h) {
      client = new Centrifuge(token.endpoint, { token: token.token, getToken })
      client.on('connected', () => h.onConnected())
      client.on('disconnected', (ctx) => h.onDisconnected(ctx.code))
      // A dropped socket the SDK is dialling again reports `connecting`, not `disconnected`: polling must resume.
      client.on('connecting', () => h.onDisconnected(0))
      // The channels are in the token, so these are server-side subscriptions.
      client.on('publication', (ctx) => h.onData(ctx.data))
      client.connect()
    },
    stop() {
      client?.disconnect()
      client = undefined
    },
  }
}
