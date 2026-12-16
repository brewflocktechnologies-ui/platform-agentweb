import { useQueryClient, type QueryClient } from '@tanstack/vue-query'
import { computed, ref, toValue, watch, onScopeDispose, type MaybeRefOrGetter } from 'vue'
import { api, ApiError } from '@/api'
import { useActiveTenant } from '@/composables/useActiveTenant'
import { scoped } from '@/queries/keys'
import { createRealtime, socketTransport, type RealtimeState } from './connection'
import { clearTyping, setTyping } from './typing'

const state = ref<RealtimeState>('off')
/** True while events are arriving: the screens then ask less often (the events say when to ask). */
export const realtimeLive = computed(() => state.value === 'live')

/** After this many ms without a push, the data is asked for again anyway: a missed event repairs itself. */
export const SAFETY_POLL_MS = 30_000
const BURST_MS = 200

/** How often to ask: the screen's own interval, or the slow safety one while events are live. */
export const pollEvery = (ms: number, live = state.value === 'live'): number =>
  live ? Math.max(ms, SAFETY_POLL_MS) : ms

/**
 * True when events may have been missed or the pace must change: on every (re)subscribe to live (what happened while
 * the socket was away was not pushed) and on leaving live (timers set while live wait 30 s).
 */
export const liveChanged = (was: RealtimeState, now: RealtimeState): boolean =>
  (was === 'live') !== (now === 'live')

interface Entry {
  tenantId: string
  users: number
  stop: () => void
}
let current: Entry | null = null

function open(tenantId: string, queryClient: QueryClient): Entry {
  let burst: ReturnType<typeof setTimeout> | undefined
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: scoped(tenantId, 'chatwork') })
    void queryClient.invalidateQueries({ queryKey: scoped(tenantId, 'chatsupervise') })
  }
  const rt = createRealtime({
    fetchToken: () => api.getRealtimeToken(),
    transportFor: socketTransport,
    // Not enrolled, no access, or live updates not set up: polling carries on, nothing to retry.
    isFinal: (e) => e instanceof ApiError && [403, 404, 503].includes(e.status),
    onState: (s) => {
      const changed = liveChanged(state.value, s)
      state.value = s
      if (changed) refresh()
    },
    onEvent: (event) => {
      // Typing is ephemeral: it goes to its own small store and never refreshes a query.
      if (event.type === 'typing') {
        if (event.conversationId && event.typing !== undefined)
          setTyping(event.conversationId, event.typing)
        return
      }
      // A message ends "is typing". (The event does not say who wrote it: the agent's own also clears it.)
      if (event.type === 'message.created' && event.conversationId)
        clearTyping(event.conversationId)
      // Events only say that something changed: the answer is asked from REST, once per burst.
      if (burst) return
      burst = setTimeout(() => {
        burst = undefined
        refresh()
      }, BURST_MS)
    },
  })
  rt.start()
  return {
    tenantId,
    users: 0,
    stop: () => {
      clearTimeout(burst)
      rt.stop()
    },
  }
}

/**
 * Holds the live-update connection while a screen that shows chat is open and the person works in a tenant. One
 * connection is shared by all screens; it closes when the last one leaves or the tenant changes.
 */
export function useRealtime(enabled: MaybeRefOrGetter<boolean> = true) {
  const tenant = useActiveTenant()
  const queryClient = useQueryClient()
  let release: (() => void) | null = null

  const stopUsing = () => {
    release?.()
    release = null
  }
  watch(
    () => [toValue(enabled), tenant.id.value] as const,
    ([on, id]) => {
      stopUsing()
      if (!on || !id) return
      if (current && current.tenantId !== id) {
        current.stop()
        current = null
      }
      const entry = (current ??= open(id, queryClient))
      entry.users++
      release = () => {
        if (--entry.users > 0) return
        entry.stop()
        if (current === entry) current = null
      }
    },
    { immediate: true },
  )
  onScopeDispose(stopUsing)
  return { state: computed(() => state.value) }
}
