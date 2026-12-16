import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, onScopeDispose, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { api, ApiError } from '@/api'
import type { ChatAgentStatus, ChatMessage, ChatQueueEntry } from '@/api/areas/chatTypes'
import { useActiveTenant } from '@/composables/useActiveTenant'
import { lastSeq, mergeMessages } from '@/features/inbox/inbox'
import { pollEvery } from '@/realtime/useRealtime'
import { scoped } from './keys'

/** How often each thing is asked again while the tab is visible (TanStack pauses hidden tabs by itself). */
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
 * Sends `beat` now and every `interval`, but not while the tab is hidden (it sends at once when it shows again),
 * and calls `end` when the page is hidden for good or `stop` is called. Returns `stop`.
 */
export function startHeartbeat(
  beat: () => Promise<unknown>,
  end: () => Promise<unknown>,
  interval = HEARTBEAT_MS,
): () => void {
  const send = () => {
    if (document.visibilityState !== 'hidden') void beat().catch(() => undefined)
  }
  const onVisible = () => send()
  const onHide = () => void end().catch(() => undefined)
  send()
  const timer = setInterval(send, interval)
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('pagehide', onHide)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('pagehide', onHide)
    onHide()
  }
}

/** While `active` is true (the page is open and the person is enrolled) this tab keeps its session alive. */
export function useAgentHeartbeat(active: MaybeRefOrGetter<boolean>) {
  let stop: (() => void) | undefined
  const tenant = useActiveTenant()
  watch(
    [() => toValue(active), () => tenant.id.value],
    ([on, id]) => {
      stop?.()
      stop =
        on && id
          ? startHeartbeat(
              () => api.heartbeat(clientSessionId()),
              () => api.endSession(clientSessionId()),
            )
          : undefined
    },
    { immediate: true },
  )
  onScopeDispose(() => stop?.())
}

export function useOffersQuery(workspaceId: Id, enabledIf: MaybeRefOrGetter<boolean> = true) {
  const { ws, key, enabled } = useScope(workspaceId)
  return useQuery({
    queryKey: computed(() => key('offers')),
    queryFn: () => api.listMyOffers(ws.value!),
    enabled: computed(() => enabled.value && toValue(enabledIf)),
    refetchInterval: () => pollEvery(POLL.offers),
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
    queryKey: computed(() => key('queue', [...toValue(inboxIds)].sort())),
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
      let messages = client.getQueryData<ChatMessage[]>(messagesKey()) ?? []
      // ponytail: at most 20 pages a poll; a thread longer than the gap since the last poll catches up next time.
      for (let page = 0; page < 20; page++) {
        const after = messages.length ? lastSeq(messages) : undefined
        const got = await api.listChatMessages(ws.value!, toValue(conversationId)!, {
          afterSeq: after,
        })
        messages = mergeMessages(messages, got.items)
        if (!got.hasMore || messages.length === 0 || after === undefined) break
      }
      return messages
    },
    enabled: computed(() => enabled.value && !!toValue(conversationId)),
    refetchInterval: () => (toValue(live) ? pollEvery(POLL.messages) : false),
    staleTime: 0,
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

export const useAcceptOffer = (ws: Id) =>
  useWorkChange(ws, (w, id: string) => api.acceptOffer(w, id))
export const useDeclineOffer = (ws: Id) =>
  useWorkChange(ws, (w, id: string) => api.declineOffer(w, id))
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
