/** Plain rules for the delivered cursor and the agent's own typing. No Vue, so they are easy to test. */

export const DELIVERED_GAP_MS = 1_000
export const TYPING_EVERY_MS = 2_000
export const TYPING_IDLE_MS = 4_000

/**
 * Sends "I have received up to seq" per conversation: never lower than before, never the same value twice, and at
 * most once per `DELIVERED_GAP_MS` per conversation (a newer value waits for the gap and goes then).
 */
export function createDeliveredTracker(
  send: (conversationId: string, seq: number) => void,
  gap = DELIVERED_GAP_MS,
) {
  const sent = new Map<string, number>()
  const wanted = new Map<string, number>()
  const timers = new Map<string, ReturnType<typeof setTimeout>>()

  function flush(id: string) {
    const seq = wanted.get(id) ?? 0
    if (seq <= (sent.get(id) ?? 0)) return
    sent.set(id, seq)
    send(id, seq)
    timers.set(
      id,
      setTimeout(() => {
        timers.delete(id)
        flush(id)
      }, gap),
    )
  }
  return {
    offer(conversationId: string, seq: number) {
      if (seq <= Math.max(wanted.get(conversationId) ?? 0, 0)) return
      wanted.set(conversationId, seq)
      if (!timers.has(conversationId)) flush(conversationId)
    },
    stop() {
      timers.forEach(clearTimeout)
      timers.clear()
    },
  }
}

/**
 * The agent's typing, from the composer's input events: `true` at most every `TYPING_EVERY_MS` while the person
 * types, `false` when the message is sent (`stop`) or after `TYPING_IDLE_MS` without input.
 */
export function createTypingSender(send: (typing: boolean) => void, now: () => number = Date.now) {
  let lastTrue = -Infinity
  let active = false
  let idle: ReturnType<typeof setTimeout> | undefined

  function stop() {
    clearTimeout(idle)
    idle = undefined
    if (!active) return
    active = false
    lastTrue = -Infinity
    send(false)
  }
  return {
    input() {
      if (!active || now() - lastTrue >= TYPING_EVERY_MS) {
        active = true
        lastTrue = now()
        send(true)
      }
      clearTimeout(idle)
      idle = setTimeout(stop, TYPING_IDLE_MS)
    },
    stop,
  }
}
