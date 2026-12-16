import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { api, type ChatLifecycle } from '@/api'
import type { ChatMessagePage } from '@/api/areas/chatTypes'
import { useActiveTenant } from '@/composables/useActiveTenant'
import { lastSeq, mergeMessages } from '@/features/inbox/inbox'
import { pollEvery } from '@/realtime/useRealtime'
import { scoped } from './keys'

/** Lists and the open thread refresh by themselves this often while the tab is visible (not in the background). */
export const SUPERVISE_POLL_MS = 10_000
const PAGE = 30

/** Every key of this area: tenant, 'chatsupervise', workspace, then what it is. */
function useKey(workspaceId: MaybeRefOrGetter<string>) {
  const tenant = useActiveTenant()
  return {
    enabled: computed(() => tenant.hasTenant.value && !!toValue(workspaceId)),
    key: (...parts: MaybeRefOrGetter<unknown>[]) =>
      computed(() => [
        ...scoped(tenant.id.value ?? '', 'chatsupervise', toValue(workspaceId)),
        ...parts.map((p) => toValue(p)),
      ]),
    all: () => scoped(tenant.id.value ?? '', 'chatsupervise', toValue(workspaceId)),
  }
}

export function useSupervisedConversationsQuery(
  workspaceId: MaybeRefOrGetter<string>,
  filter: {
    lifecycle: MaybeRefOrGetter<ChatLifecycle>
    inboxId: MaybeRefOrGetter<string | undefined>
  },
) {
  const k = useKey(workspaceId)
  return useInfiniteQuery({
    queryKey: computed(
      () =>
        [
          ...k.all(),
          'conversations',
          toValue(filter.lifecycle),
          toValue(filter.inboxId) ?? 'all',
        ] as const,
    ),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      api.listWorkspaceConversations(toValue(workspaceId), {
        lifecycle: toValue(filter.lifecycle),
        inboxId: toValue(filter.inboxId),
        beforeId: pageParam,
        limit: PAGE,
      }),
    getNextPageParam: (last) => last.nextBeforeId ?? undefined,
    enabled: k.enabled,
    refetchInterval: () => pollEvery(SUPERVISE_POLL_MS),
    placeholderData: keepPreviousData,
  })
}

export function useSupervisedMessagesQuery(
  workspaceId: MaybeRefOrGetter<string>,
  conversationId: MaybeRefOrGetter<string | null>,
) {
  const client = useQueryClient()
  const k = useKey(workspaceId)
  const messagesKey = k.key(
    'messages',
    computed(() => toValue(conversationId)),
  )
  return useQuery({
    queryKey: messagesKey,
    queryFn: async () => {
      const key = messagesKey.value
      const latest = await api.listSupervisedMessages(
        toValue(workspaceId),
        toValue(conversationId)!,
      )
      // Kept with what was loaded before, unless more than a page arrived since (a gap): then from the latest again.
      const old = client.getQueryData<ChatMessagePage>(key)?.items ?? []
      const joins = (latest.items[0]?.seq ?? 0) <= lastSeq(old) + 1
      return { ...latest, items: joins ? mergeMessages(old, latest.items) : latest.items }
    },
    enabled: computed(() => k.enabled.value && !!toValue(conversationId)),
    // Not slowed while live: a message is not pushed to a supervisor, only queue changes are.
    refetchInterval: SUPERVISE_POLL_MS,
  })
}

/** The page of messages before `beforeSeq`, added to the open history's cache. */
export function useEarlierSupervisedMessages(workspaceId: MaybeRefOrGetter<string>) {
  const client = useQueryClient()
  const k = useKey(workspaceId)
  return useMutation({
    mutationFn: (v: { conversationId: string; beforeSeq: number }) =>
      api.listSupervisedMessages(toValue(workspaceId), v.conversationId, {
        beforeSeq: v.beforeSeq,
      }),
    onSuccess: (page, v) =>
      client.setQueryData<ChatMessagePage>(
        [...k.all(), 'messages', v.conversationId],
        (old) => old && { ...old, items: mergeMessages(page.items, old.items) },
      ),
  })
}

export function useSupervisedAgentsQuery(workspaceId: MaybeRefOrGetter<string>) {
  const k = useKey(workspaceId)
  return useQuery({
    queryKey: k.key('agents'),
    queryFn: () => api.listSupervisedAgents(toValue(workspaceId)),
    enabled: k.enabled,
    refetchInterval: () => pollEvery(SUPERVISE_POLL_MS),
  })
}

export function useSupervisedInboxesQuery(workspaceId: MaybeRefOrGetter<string>) {
  const k = useKey(workspaceId)
  return useQuery({
    queryKey: k.key('inboxes'),
    queryFn: () => api.listSupervisedInboxes(toValue(workspaceId)),
    enabled: k.enabled,
  })
}

/**
 * Names for user ids: the workspace's members, then the tenant's team. Either list may be refused (it needs a
 * management permission the supervisor may lack); then those people show without a name.
 */
export function useUserNamesQuery(workspaceId: MaybeRefOrGetter<string>) {
  const k = useKey(workspaceId)
  return useQuery({
    queryKey: k.key('names'),
    queryFn: async () => {
      const [members, team] = await Promise.allSettled([
        api.listUnitMembers('workspaces', toValue(workspaceId), { page: 0, size: 100 }),
        api.listTeam({ page: 0, size: 100 }),
      ])
      const names: Record<string, { name: string; email: string | null }> = {}
      for (const list of [team, members]) {
        if (list.status !== 'fulfilled') continue
        for (const m of list.value.items)
          if (m.displayName ?? m.email)
            names[m.userId] = { name: m.displayName ?? m.email!, email: m.email }
      }
      return names
    },
    enabled: k.enabled,
    staleTime: 60_000,
  })
}

/** A supervisor's change leaves every list and thread of the workspace stale. */
function useSuperviseChange<V>(
  workspaceId: MaybeRefOrGetter<string>,
  change: (workspace: string, variables: V) => Promise<unknown>,
) {
  const client = useQueryClient()
  const k = useKey(workspaceId)
  return useMutation({
    mutationFn: (variables: V) => change(toValue(workspaceId), variables),
    onSettled: () => client.invalidateQueries({ queryKey: k.all() }),
  })
}

export const useSuperviseClose = (workspaceId: MaybeRefOrGetter<string>) =>
  useSuperviseChange(workspaceId, (ws, id: string) => api.superviseClose(ws, id))
export const useSuperviseTransfer = (workspaceId: MaybeRefOrGetter<string>) =>
  useSuperviseChange(workspaceId, (ws, v: { id: string; toInboxId: string }) =>
    api.superviseTransfer(ws, v.id, v.toInboxId),
  )
