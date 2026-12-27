import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, onScopeDispose, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { api, ApiError } from '@/api'
import type { ChatAgentStatus, ChatMessage, ChatQueueEntry } from '@/api/areas/chatTypes'
import { useActiveTenant } from '@/composables/useActiveTenant'
import { lastSeq, mergeMessages } from '@/features/inbox/inbox'
import { pollEvery } from '@/realtime/useRealtime'
import { scoped } from './keys'
import { setPresence } from './presence'

/** How often each thing is asked again while the tab is visible (TanStack pauses hidden tabs; offers go on). */
export const POLL = { offers: 3000, messages: 3000, conversations: 5000, queue: 5000, agent: 10000 }
export const HEARTBEAT_MS = 15_000

type Id = MaybeRefOrGetter<string | null | undefined>

/** Every key is `tenant / id / chatwork / workspace / ...`; nothing is asked without a tenant and a workspace. */
function useScope(workspaceId: Id) {
  const tenant = useActiveTenant()
  const ws = computed(() => toValue(workspaceId) ?? null)
  return {
    ws,
    key: (...parts: unknown[]) =>
      scoped(tenant.id.value ?? 'none', 'chatwork', ws.value ?? 'none', ...parts),
    base: () => scoped(tenant.id.value ?? 'none', 'chatwork', ws.value ?? 'none'),
    enabled: computed(() => tenant.hasTenant.value && !!ws.value),
  }
}

/** The caller as an agent. A 404 (not enrolled) is an answer, not a failure to retry. */
export function useMyAgentQuery(workspaceId: Id) {
  const { ws, key, enabled } = useScope(workspaceId)
  return useQuery({
    queryKey: computed(() => key('agent')),
    queryFn: () => api.getMyAgent(ws.value!),
    enabled,
    retry: false,
    refetchInterval: () => pollEvery(POLL.agent),
  })
}

export const isNotEnrolled = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 404

export function useSetMyStatus(workspaceId: Id) {
  const client = useQueryClient()
  const { ws, key } = useScope(workspaceId)
  return useMutation({
    mutationFn: (status: ChatAgentStatus) => api.setMyStatus(status, ws.value!),
    onSuccess: (agent) => {
      client.setQueryData(key('agent'), agent)
      void client.invalidateQueries({ queryKey: key('offers') })
    },
  })
}

/** One id per browser tab, made once and kept in memory. */
let tabSession: string | undefined
export const clientSessionId = (): string => (tabSession ??= crypto.randomUUID())

/**
 * Calls `tick` every `ms`, from a Web Worker: browsers slow a hidden tab's own timers to once a minute, which is past
 * the server's 45 s lease. Without `Worker` (tests) it is a plain timer. Returns the way to stop.
 */
function every(tick: () => void, ms: number): () => void {
  if (typeof Worker === 'undefined') {
    const timer = setInterval(tick, ms)
    return () => clearInterval(timer)
  }
  const worker = new Worker(new URL('./heartbeat.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = tick
  worker.postMessage(ms)
  return () => worker.terminate()
}

/**
 * Sends `beat` now and every `interval`, also while the tab is hidden (and at once when it shows again), and calls
 * `end` when the page is hidden for good or `stop` is called. Returns `stop`.
 */
export function startHeartbeat(
  beat: () => Promise<unknown>,
  end: () => Promise<unknown>,
  interval = HEARTBEAT_MS,
): () => Promise<unknown> {
  const send = () => void beat().catch(() => undefined)
  const onVisible = () => document.visibilityState !== 'hidden' && send()
  const leave = () => end().catch(() => undefined)
  const onHide = () => void leave()
  let stopped = false
  send()
  const stopTimer = every(send, interval)
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('pagehide', onHide)
  return () => {
    if (stopped) return Promise.resolve()
    stopped = true
    stopTimer()
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('pagehide', onHide)
    return leave()
  }
}

/**
 * While `active` is true (the person is enrolled) this tab keeps its session alive. Called once, by the shell
 * (`useChatAlerts`): one heartbeat per tab, on every page.
 */
export function useAgentHeartbeat(active: MaybeRefOrGetter<boolean>) {
  let stop: (() => Promise<unknown>) | undefined
  const tenant = useActiveTenant()
  watch(
    [() => toValue(active), () => tenant.id.value],
    ([on, id]) => {
      void stop?.()
      stop =
        on && id
          ? startHeartbeat(
              () => api.heartbeat(clientSessionId()),
              () => api.endSession(clientSessionId()),
            )
          : undefined
      setPresence(stop)
    },
    { immediate: true },
  )
  onScopeDispose(() => void stop?.())
}

export function useOffersQuery(workspaceId: Id, enabledIf: MaybeRefOrGetter<boolean> = true) {
  const { ws, key, enabled } = useScope(workspaceId)
  return useQuery({
    queryKey: computed(() => key('offers')),
    queryFn: () => api.listMyOffers(ws.value!),
    enabled: computed(() => enabled.value && toValue(enabledIf)),
    refetchInterval: () => pollEvery(POLL.offers),
    // An offer runs out in seconds, and the agent may be in another tab.
    refetchIntervalInBackground: true,
  })
}

export function useMyConversationsQuery(
  workspaceId: Id,
  enabledIf: MaybeRefOrGetter<boolean> = true,
) {
  const { ws, key, enabled } = useScope(workspaceId)
  return useQuery({
    queryKey: computed(() => key('conversations')),
    queryFn: () => api.listMyConversations(ws.value!),
    enabled: computed(() => enabled.value && toValue(enabledIf)),
    refetchInterval: () => pollEvery(POLL.conversations),
  })
}

export function useInboxesQuery(workspaceId: Id) {
  const { ws, key, enabled } = useScope(workspaceId)
  return useQuery({
    queryKey: computed(() => key('inboxes')),
    queryFn: () => api.listInboxesForAgent(ws.value!),
    enabled,
  })
}

/** The waiting conversations of the given inboxes, oldest first, each knowing its inbox's name by `inboxId`. */
export function useWaitingQuery(workspaceId: Id, inboxIds: MaybeRefOrGetter<string[]>) {
  const { ws, key, enabled } = useScope(workspaceId)
  return useQuery({
    queryKey: computed(() =>
      key(
        'queue',
        [...toValue(inboxIds)].sort((a, b) => a.localeCompare(b)),
      ),
    ),
    queryFn: async (): Promise<ChatQueueEntry[]> => {
      const lists = await Promise.all(toValue(inboxIds).map((id) => api.listQueue(ws.value!, id)))
      return lists.flat().sort((a, b) => a.queuedAt - b.queuedAt)
    },
    enabled: computed(() => enabled.value && toValue(inboxIds).length > 0),
    refetchInterval: () => pollEvery(POLL.queue),
  })
}

/** One conversation by id: for an address that is in none of the lists (a conversation just closed or transferred). */
export function useConversationQuery(
  workspaceId: Id,
  id: MaybeRefOrGetter<string | undefined>,
  on: MaybeRefOrGetter<boolean>,
) {
  const { ws, key, enabled } = useScope(workspaceId)
  return useQuery({
    queryKey: computed(() => key('conversation', toValue(id))),
    queryFn: () => api.getConversation(ws.value!, toValue(id)!),
    enabled: computed(() => enabled.value && !!toValue(id) && toValue(on)),
    retry: false,
  })
}

/**
 * The thread's messages. Each fetch asks only for what is after the last one seen and merges it in (no duplicates), so
 * the list grows by polling. `live` false (a closed conversation) stops the polling.
 */
export function useMessagesQuery(
  workspaceId: Id,
  conversationId: MaybeRefOrGetter<string | undefined>,
  live: MaybeRefOrGetter<boolean>,
) {
  const client = useQueryClient()
  const { ws, key, enabled } = useScope(workspaceId)
  const messagesKey = () => key('messages', toValue(conversationId))
  return useQuery({
    queryKey: computed(messagesKey),
    queryFn: async (): Promise<ChatMessage[]> => {
      const k = messagesKey()
      let messages = client.getQueryData<ChatMessage[]>(k) ?? []
      // ponytail: at most 20 pages a poll; a thread longer than the gap since the last poll catches up next time.
      for (let page = 0; page < 20; page++) {
        const after = messages.length ? lastSeq(messages) : undefined
        const got = await api.listChatMessages(ws.value!, toValue(conversationId)!, {
          afterSeq: after,
        })
        messages = mergeMessages(messages, got.items)
        if (!got.hasMore || messages.length === 0 || after === undefined) break
      }
      // Read again: earlier messages may have been added while this was on its way.
      return mergeMessages(client.getQueryData<ChatMessage[]>(k) ?? [], messages)
    },
    enabled: computed(() => enabled.value && !!toValue(conversationId)),
    refetchInterval: () => (toValue(live) ? pollEvery(POLL.messages) : false),
    staleTime: 0,
  })
}

/** The page of messages before `beforeSeq`, added to the thread's cache. */
export function useEarlierMessages(workspaceId: Id) {
  const client = useQueryClient()
  const { ws, key } = useScope(workspaceId)
  return useMutation({
    mutationFn: (v: { conversationId: string; beforeSeq: number }) =>
      api.listChatMessages(ws.value!, v.conversationId, { beforeSeq: v.beforeSeq }),
    onSuccess: (page, v) =>
      client.setQueryData<ChatMessage[]>(key('messages', v.conversationId), (old) =>
        mergeMessages(old ?? [], page.items),
      ),
  })
}

/** Every change leaves the lists stale. */
function useWorkChange<V, R>(workspaceId: Id, change: (ws: string, v: V) => Promise<R>) {
  const client = useQueryClient()
  const { ws, base } = useScope(workspaceId)
  return useMutation({
    mutationFn: (v: V) => change(ws.value!, v),
    onSettled: () => client.invalidateQueries({ queryKey: base() }),
  })
}

/** An offer is answered in its own workspace, which need not be the selected one: offers come tenant wide. */
function useOfferAnswer(answer: (ws: string, id: string) => Promise<unknown>) {
  const client = useQueryClient()
  const tenant = useActiveTenant()
  return useMutation({
    mutationFn: (offer: { id: string; workspaceId: string }) => answer(offer.workspaceId, offer.id),
    onSettled: () =>
      client.invalidateQueries({ queryKey: scoped(tenant.id.value ?? 'none', 'chatwork') }),
  })
}
export const useAcceptOffer = () => useOfferAnswer((ws, id) => api.acceptOffer(ws, id))
export const useDeclineOffer = () => useOfferAnswer((ws, id) => api.declineOffer(ws, id))
export const useClaimEntry = (ws: Id) => useWorkChange(ws, (w, id: string) => api.claimEntry(w, id))
export const useCloseConversation = (ws: Id) =>
  useWorkChange(ws, (w, id: string) => api.closeConversation(w, id))
export const useTransferConversation = (ws: Id) =>
  useWorkChange(ws, (w, v: { id: string; toInboxId: string }) =>
    api.transferConversation(w, v.id, v.toInboxId),
  )

export function useSendMessage(workspaceId: Id) {
  const client = useQueryClient()
  const { ws, key, base } = useScope(workspaceId)
  return useMutation({
    mutationFn: (v: { conversationId: string; clientMessageId: string; body: string }) =>
      api.sendChatMessage(ws.value!, v.conversationId, {
        clientMessageId: v.clientMessageId,
        body: v.body,
      }),
    onSuccess: (message, v) => {
      const k = key('messages', v.conversationId)
      client.setQueryData<ChatMessage[]>(k, (old) => mergeMessages(old ?? [], [message]))
      void client.invalidateQueries({ queryKey: key('conversations') })
    },
    onError: () => client.invalidateQueries({ queryKey: base() }),
  })
}

export function useSetReadCursor(workspaceId: Id) {
  const client = useQueryClient()
  const { ws, key } = useScope(workspaceId)
  return useMutation({
    mutationFn: (v: { conversationId: string; seq: number }) =>
      api.setReadCursor(ws.value!, v.conversationId, v.seq),
    onSuccess: () => client.invalidateQueries({ queryKey: key('conversations') }),
  })
}

/**
 * Tells the server what this dashboard has received. Nothing in the cache changes (the server publishes the receipt to
 * the customer), so there is no mutation state: a failure is dropped, the next message sends it again.
 */
export function useDeliveredCursor(workspaceId: Id) {
  const { ws } = useScope(workspaceId)
  return (conversationId: string, seq: number) => {
    if (ws.value) void api.setDeliveredCursor(ws.value, conversationId, seq).catch(() => undefined)
  }
}

/** The agent's own typing: ephemeral and best effort, nothing is cached. */
export function useSendTyping(workspaceId: Id) {
  const { ws } = useScope(workspaceId)
  return (conversationId: string, typing: boolean) => {
    if (ws.value) void api.sendTyping(ws.value, conversationId, typing).catch(() => undefined)
  }
}
