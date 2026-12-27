import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { ChatLifecycle } from '@/api'
import {
  SUPERVISE_POLL_MS,
  useEarlierSupervisedMessages,
  useSuperviseClose,
  useSuperviseTransfer,
  useSupervisedAgentsQuery,
  useSupervisedConversationsQuery,
  useSupervisedInboxesQuery,
  useSupervisedMessagesQuery,
  useUserNamesQuery,
} from '@/queries/chatSupervise'
import { idle, newClient, run, signedInto } from './hooks-helper'

const WS = 'w-1'

beforeEach(() => localStorage.clear())
afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

describe('the supervisor queries', () => {
  it('stay off while no tenant is chosen', async () => {
    signedInto(null)
    const { result } = run(() => useSupervisedAgentsQuery(WS))
    await idle()
    expect(result.fetchStatus.value).toBe('idle')
    expect(result.data.value).toBeUndefined()
  })

  it('stay off without a workspace even with a tenant', async () => {
    signedInto('t-acme')
    const { result } = run(() => useSupervisedInboxesQuery(''))
    await idle()
    expect(result.fetchStatus.value).toBe('idle')
  })

  it('list the workspace conversations, filtered by lifecycle', async () => {
    signedInto('t-acme')
    const lifecycle = ref<ChatLifecycle>('OPEN')
    const { result } = run(() =>
      useSupervisedConversationsQuery(WS, { lifecycle, inboxId: () => undefined }),
    )
    await vi.waitFor(() => expect(result.data.value?.pages[0]?.items).toHaveLength(3))
    expect(result.data.value?.pages[0]?.items.every((c) => c.lifecycle === 'OPEN')).toBe(true)
    lifecycle.value = 'CLOSED'
    await vi.waitFor(() => expect(result.data.value?.pages[0]?.items).toHaveLength(1))
  })

  it('page by the last id and stop when the server sends no cursor', async () => {
    signedInto('t-acme')
    const { result } = run(() =>
      useSupervisedConversationsQuery(WS, { lifecycle: 'OPEN', inboxId: () => undefined }),
    )
    await vi.waitFor(() => expect(result.data.value).toBeDefined())
    expect(result.hasNextPage.value).toBe(false)
  })

  it('load the agents, the inboxes and the names of the people in them', async () => {
    signedInto('t-acme')
    const agents = run(() => useSupervisedAgentsQuery(WS))
    const inboxes = run(() => useSupervisedInboxesQuery(WS))
    const names = run(() => useUserNamesQuery(WS))
    await vi.waitFor(() => expect(agents.result.data.value?.length).toBeGreaterThan(0))
    await vi.waitFor(() => expect(inboxes.result.data.value?.length).toBeGreaterThan(0))
    await vi.waitFor(() => expect(names.result.data.value).toBeDefined())
    for (const entry of Object.values(names.result.data.value ?? {}))
      expect(entry.name.length).toBeGreaterThan(0)
  })

  it('names people without a name list when both lists are refused', async () => {
    signedInto('t-acme')
    vi.spyOn(api, 'listUnitMembers').mockRejectedValue(new Error('403'))
    vi.spyOn(api, 'listTeam').mockRejectedValue(new Error('403'))
    const { result } = run(() => useUserNamesQuery(WS))
    await vi.waitFor(() => expect(result.data.value).toEqual({}))
  })

  it('keep the loaded messages when a refresh joins them, and start again after a gap', async () => {
    signedInto('t-acme')
    const listed = await api.listWorkspaceConversations(WS)
    const id = listed.items[0]!.id
    const { result, client } = run(() => useSupervisedMessagesQuery(WS, id))
    await vi.waitFor(() => expect(result.data.value?.items.length).toBeGreaterThan(0))
    const first = result.data.value!.items
    // A refresh with the same messages leaves them as they were, in order and once each
    await result.refetch()
    expect(result.data.value!.items.map((m) => m.seq)).toEqual(first.map((m) => m.seq))
    // More than a page arrived since: the newer page replaces what was held
    const latest = { ...result.data.value!, items: [{ ...first[0]!, seq: 9_999 }] }
    vi.spyOn(api, 'listSupervisedMessages').mockResolvedValue(latest)
    await result.refetch()
    expect(result.data.value!.items.map((m) => m.seq)).toEqual([9_999])
    expect(client.getQueryCache().getAll().length).toBeGreaterThan(0)
  })

  it('stay off for the messages while no conversation is open', async () => {
    signedInto('t-acme')
    const { result } = run(() => useSupervisedMessagesQuery(WS, null))
    await idle()
    expect(result.fetchStatus.value).toBe('idle')
  })

  it('add an earlier page in front of the open history', async () => {
    signedInto('t-acme')
    const id = (await api.listWorkspaceConversations(WS)).items[0]!.id
    const { result: messages, client } = run(() => useSupervisedMessagesQuery(WS, id))
    await vi.waitFor(() => expect(messages.data.value?.items.length).toBeGreaterThan(0))
    const held = messages.data.value!
    const earlier = {
      ...held,
      items: [{ ...held.items[0]!, id: 'earlier-1', clientMessageId: 'earlier-1', seq: -5 }],
      hasMore: false,
    }
    vi.spyOn(api, 'listSupervisedMessages').mockResolvedValueOnce(earlier)
    const more = run(() => useEarlierSupervisedMessages(WS), client).result
    await more.mutateAsync({ conversationId: id, beforeSeq: held.items[0]!.seq })
    await vi.waitFor(() => expect(messages.data.value!.items[0]!.seq).toBe(-5))
    expect(messages.data.value!.items).toHaveLength(held.items.length + 1)
  })
})

describe('a supervisor change', () => {
  it('closes a conversation and marks every list of the workspace stale', async () => {
    signedInto('t-acme')
    const client = newClient()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const open = (await api.listWorkspaceConversations(WS, { lifecycle: 'OPEN' })).items[0]!
    const close = run(() => useSuperviseClose(WS), client).result
    await close.mutateAsync(open.id)
    await vi.waitFor(() => expect(invalidate).toHaveBeenCalled())
    const key = (invalidate.mock.calls[0]![0] as { queryKey: unknown[] }).queryKey
    expect(key.slice(0, 2)).toEqual(['tenant', 't-acme'])
    expect(key).toContain('chatsupervise')
    const after = await api.listWorkspaceConversations(WS, { lifecycle: 'OPEN' })
    expect(after.items.some((c) => c.id === open.id)).toBe(false)
  })

  it('transfers a conversation to another inbox, and refuses a closed one', async () => {
    signedInto('t-acme')
    const client = newClient()
    const transfer = run(() => useSuperviseTransfer(WS), client).result
    const inboxes = await api.listSupervisedInboxes(WS)
    const open = (await api.listWorkspaceConversations(WS, { lifecycle: 'OPEN' })).items[0]!
    const target = inboxes.find((i) => i.id !== open.inboxId && i.status === 'ACTIVE')!
    await transfer.mutateAsync({ id: open.id, toInboxId: target.id })
    const moved = await api.listWorkspaceConversations(WS, { inboxId: target.id })
    expect(moved.items.some((c) => c.id === open.id)).toBe(true)
    const closed = (await api.listWorkspaceConversations(WS, { lifecycle: 'CLOSED' })).items[0]!
    await expect(transfer.mutateAsync({ id: closed.id, toInboxId: target.id })).rejects.toThrow()
  })

  it('polls the lists no faster than the safety net says', () => {
    expect(SUPERVISE_POLL_MS).toBe(10_000)
  })
})
