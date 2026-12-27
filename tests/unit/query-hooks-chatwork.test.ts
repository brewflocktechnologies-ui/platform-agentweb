import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/api'
import { setActiveTenant } from '@/api/context'
import type { ChatMessage } from '@/api/areas/chatTypes'
import {
  clientSessionId,
  isNotEnrolled,
  useAcceptOffer,
  useAgentHeartbeat,
  useClaimEntry,
  useCloseConversation,
  useConversationQuery,
  useDeclineOffer,
  useDeliveredCursor,
  useEarlierMessages,
  useInboxesQuery,
  useMessagesQuery,
  useMyAgentQuery,
  useMyConversationsQuery,
  useOffersQuery,
  useSendMessage,
  useSendTyping,
  useSetMyStatus,
  useSetReadCursor,
  useTransferConversation,
  useWaitingQuery,
} from '@/queries/chatWork'
import { scoped } from '@/queries/keys'
import { idle, newClient, run, signedInto } from './hooks-helper'

const WS = 'w-1'
const base = scoped('t-acme', 'chatwork', WS)

beforeEach(() => localStorage.clear())
afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

const message = (seq: number, id = `m-${seq}`): ChatMessage =>
  ({ id, clientMessageId: id, seq, body: `text ${seq}` }) as unknown as ChatMessage

describe('small helpers', () => {
  it('treats only a 404 as "not enrolled"', () => {
    expect(isNotEnrolled(new ApiError(404, 'no'))).toBe(true)
    expect(isNotEnrolled(new ApiError(500, 'no'))).toBe(false)
    expect(isNotEnrolled(new Error('404'))).toBe(false)
  })

  it('keeps one id for the tab', () => {
    expect(clientSessionId()).toBe(clientSessionId())
    expect(clientSessionId()).toMatch(/^[0-9a-f-]{36}$/)
  })
})

describe('the agent queries', () => {
  it('stay off without a tenant, without a workspace, and when told to', async () => {
    signedInto(null)
    const noTenant = run(() => useMyAgentQuery(WS)).result
    signedInto('t-acme')
    const noWorkspace = run(() => useInboxesQuery(null)).result
    const off = run(() => useOffersQuery(WS, false)).result
    const offList = run(() => useMyConversationsQuery(WS, () => false)).result
    await idle()
    for (const q of [noTenant, noWorkspace, off, offList]) expect(q.fetchStatus.value).toBe('idle')
  })

  it('load the agent, the offers, the conversations and the inboxes', async () => {
    signedInto('t-acme')
    const agent = run(() => useMyAgentQuery(WS)).result
    const offers = run(() => useOffersQuery(WS)).result
    const mine = run(() => useMyConversationsQuery(WS)).result
    const inboxes = run(() => useInboxesQuery(WS)).result
    await vi.waitFor(() => expect(agent.data.value?.status).toBe('AVAILABLE'))
    await vi.waitFor(() => expect(offers.data.value).toBeDefined())
    await vi.waitFor(() => expect(mine.data.value?.length).toBeGreaterThan(0))
    await vi.waitFor(() => expect(inboxes.data.value?.length).toBeGreaterThan(0))
  })

  it('answer "not enrolled" once, without retrying', async () => {
    signedInto('t-acme')
    const spy = vi
      .spyOn(api, 'getMyAgent')
      .mockRejectedValue(new ApiError(404, 'no', 'CHAT_NOT_FOUND'))
    const { result } = run(() => useMyAgentQuery(WS))
    await vi.waitFor(() => expect(isNotEnrolled(result.error.value)).toBe(true))
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('collect the waiting conversations of several inboxes, oldest first', async () => {
    signedInto('t-acme')
    vi.spyOn(api, 'listQueue').mockImplementation(async (_ws, inboxId) =>
      inboxId === 'i-1'
        ? ([{ id: 'q-new', queuedAt: 300 }] as never)
        : ([
            { id: 'q-old', queuedAt: 100 },
            { id: 'q-mid', queuedAt: 200 },
          ] as never),
    )
    const ids = ['i-2', 'i-1']
    const { result } = run(() => useWaitingQuery(WS, () => ids))
    await vi.waitFor(() => expect(result.data.value).toHaveLength(3))
    expect(result.data.value!.map((e) => e.id)).toEqual(['q-old', 'q-mid', 'q-new'])
    const none = run(() => useWaitingQuery(WS, []))
    await idle()
    expect(none.result.fetchStatus.value).toBe('idle')
  })

  it('load one conversation by id, only while asked to', async () => {
    signedInto('t-acme')
    const [first] = await api.listMyConversations(WS)
    const off = run(() => useConversationQuery(WS, first!.id, false)).result
    const on = run(() => useConversationQuery(WS, first!.id, true)).result
    const noId = run(() => useConversationQuery(WS, undefined, true)).result
    await vi.waitFor(() => expect(on.data.value?.id).toBe(first!.id))
    expect(off.fetchStatus.value).toBe('idle')
    expect(noId.fetchStatus.value).toBe('idle')
  })

  it('does not retry a conversation that is not there', async () => {
    signedInto('t-acme')
    const spy = vi.spyOn(api, 'getConversation').mockRejectedValue(new ApiError(404, 'no'))
    const { result } = run(() => useConversationQuery(WS, 'gone', true))
    await vi.waitFor(() => expect(result.isError.value).toBe(true))
    expect(spy).toHaveBeenCalledTimes(1)
  })
})

describe('the thread', () => {
  it('grows by asking only for what follows the last message, with no duplicates', async () => {
    signedInto('t-acme')
    const spy = vi
      .spyOn(api, 'listChatMessages')
      .mockResolvedValueOnce({ items: [message(1), message(2)], hasMore: false, lastMessageSeq: 2 })
      .mockResolvedValueOnce({ items: [message(2), message(3)], hasMore: false, lastMessageSeq: 3 })
    const { result } = run(() => useMessagesQuery(WS, 'c-1', true))
    await vi.waitFor(() => expect(result.data.value).toHaveLength(2))
    await result.refetch()
    expect(result.data.value!.map((m) => m.seq)).toEqual([1, 2, 3])
    expect(spy.mock.calls[1]![2]).toEqual({ afterSeq: 2 })
  })

  it('keeps asking while the server says there is more', async () => {
    signedInto('t-acme')
    const spy = vi
      .spyOn(api, 'listChatMessages')
      .mockResolvedValueOnce({ items: [message(1)], hasMore: false, lastMessageSeq: 1 })
      .mockResolvedValueOnce({ items: [message(2)], hasMore: true, lastMessageSeq: 3 })
      .mockResolvedValueOnce({ items: [message(3)], hasMore: false, lastMessageSeq: 3 })
    const { result } = run(() => useMessagesQuery(WS, 'c-1', false))
    await vi.waitFor(() => expect(result.data.value).toHaveLength(1))
    await result.refetch()
    expect(result.data.value!.map((m) => m.seq)).toEqual([1, 2, 3])
    expect(spy).toHaveBeenCalledTimes(3)
  })

  it('stays off with no conversation', async () => {
    signedInto('t-acme')
    const { result } = run(() => useMessagesQuery(WS, undefined, true))
    await idle()
    expect(result.fetchStatus.value).toBe('idle')
  })

  it('adds an earlier page in front of the thread', async () => {
    signedInto('t-acme')
    const client = newClient()
    client.setQueryData([...base, 'messages', 'c-1'], [message(5), message(6)])
    vi.spyOn(api, 'listChatMessages').mockResolvedValue({
      items: [message(3), message(4)],
      hasMore: false,
      lastMessageSeq: 6,
    })
    const { result } = run(() => useEarlierMessages(WS), client)
    await idle()
    await result.mutateAsync({ conversationId: 'c-1', beforeSeq: 5 })
    const held = client.getQueryData<ChatMessage[]>([...base, 'messages', 'c-1'])
    expect(held!.map((m) => m.seq)).toEqual([3, 4, 5, 6])
  })
})

describe('what an agent does', () => {
  /** Runs `hook`, waits until the tenant list is in so the key is the real one, and spies on invalidation. */
  async function withClient<T>(hook: () => T) {
    signedInto('t-acme')
    const client = newClient()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const { result } = run(hook, client)
    await vi.waitFor(() => expect(client.getQueryData(['me', 'tenants'])).toBeDefined())
    return { result, client, invalidate }
  }
  const keyOf = (spy: ReturnType<typeof vi.spyOn>, call = 0) =>
    (spy.mock.calls[call]![0] as { queryKey: unknown[] }).queryKey

  it('sets their status, keeps the answer and refreshes the offers', async () => {
    const { result, client, invalidate } = await withClient(() => useSetMyStatus(WS))
    const agent = await result.mutateAsync('BREAK')
    expect(agent.status).toBe('BREAK')
    expect(client.getQueryData([...base, 'agent'])).toEqual(agent)
    expect(keyOf(invalidate)).toEqual([...base, 'offers'])
    await result.mutateAsync('AVAILABLE')
  })

  it('claims a waiting conversation and marks the workspace stale', async () => {
    const spy = vi.spyOn(api, 'claimEntry').mockResolvedValue({} as never)
    const { result, invalidate } = await withClient(() => useClaimEntry(WS))
    await result.mutateAsync('q-1')
    expect(spy).toHaveBeenCalledWith(WS, 'q-1')
    await vi.waitFor(() => expect(invalidate).toHaveBeenCalled())
    expect(keyOf(invalidate)).toEqual([...base])
  })

  it('closes a conversation and marks the workspace stale', async () => {
    const spy = vi.spyOn(api, 'closeConversation').mockResolvedValue({} as never)
    const { result, invalidate } = await withClient(() => useCloseConversation(WS))
    await result.mutateAsync('c-1')
    expect(spy).toHaveBeenCalledWith(WS, 'c-1')
    await vi.waitFor(() => expect(invalidate).toHaveBeenCalled())
    expect(keyOf(invalidate)).toEqual([...base])
  })

  it('transfers a conversation to another inbox', async () => {
    const spy = vi.spyOn(api, 'transferConversation').mockResolvedValue({} as never)
    const { result, invalidate } = await withClient(() => useTransferConversation(WS))
    await result.mutateAsync({ id: 'c-1', toInboxId: 'i-2' })
    expect(spy).toHaveBeenCalledWith(WS, 'c-1', 'i-2')
    await vi.waitFor(() => expect(invalidate).toHaveBeenCalled())
  })

  it('answers an offer in its own workspace and refreshes the whole tenant', async () => {
    const accept = vi.spyOn(api, 'acceptOffer').mockResolvedValue({} as never)
    const decline = vi.spyOn(api, 'declineOffer').mockResolvedValue({} as never)
    const a = await withClient(() => useAcceptOffer())
    await a.result.mutateAsync({ id: 'o-1', workspaceId: 'w-2' })
    expect(accept).toHaveBeenCalledWith('w-2', 'o-1')
    await vi.waitFor(() => expect(a.invalidate).toHaveBeenCalled())
    expect(keyOf(a.invalidate)).toEqual(['tenant', 't-acme', 'chatwork'])
    const d = await withClient(() => useDeclineOffer())
    await d.result.mutateAsync({ id: 'o-2', workspaceId: 'w-3' })
    expect(decline).toHaveBeenCalledWith('w-3', 'o-2')
  })

  it('adds a sent message to the thread and refreshes the conversation list', async () => {
    const sent = message(7, 'sent-1')
    vi.spyOn(api, 'sendChatMessage').mockResolvedValue(sent)
    const { result, client, invalidate } = await withClient(() => useSendMessage(WS))
    client.setQueryData([...base, 'messages', 'c-1'], [message(6)])
    await result.mutateAsync({ conversationId: 'c-1', clientMessageId: 'sent-1', body: 'hi' })
    expect(
      client.getQueryData<ChatMessage[]>([...base, 'messages', 'c-1'])!.map((m) => m.seq),
    ).toEqual([6, 7])
    expect(keyOf(invalidate)).toEqual([...base, 'conversations'])
  })

  it('refreshes everything when a message fails to send', async () => {
    vi.spyOn(api, 'sendChatMessage').mockRejectedValue(new Error('down'))
    const { result, invalidate } = await withClient(() => useSendMessage(WS))
    await expect(
      result.mutateAsync({ conversationId: 'c-1', clientMessageId: 'x', body: 'hi' }),
    ).rejects.toThrow('down')
    await vi.waitFor(() => expect(invalidate).toHaveBeenCalled())
    expect(keyOf(invalidate)).toEqual([...base])
  })

  it('moves the read cursor and refreshes the conversation list', async () => {
    const spy = vi.spyOn(api, 'setReadCursor').mockResolvedValue(undefined as never)
    const { result, invalidate } = await withClient(() => useSetReadCursor(WS))
    await result.mutateAsync({ conversationId: 'c-1', seq: 4 })
    expect(spy).toHaveBeenCalledWith(WS, 'c-1', 4)
    await vi.waitFor(() => expect(invalidate).toHaveBeenCalled())
    expect(keyOf(invalidate)).toEqual([...base, 'conversations'])
  })
})

describe('best effort calls', () => {
  it('tell the server what was delivered and what is being typed, and drop a failure', async () => {
    signedInto('t-acme')
    const delivered = vi.spyOn(api, 'setDeliveredCursor').mockRejectedValue(new Error('down'))
    const typing = vi.spyOn(api, 'sendTyping').mockRejectedValue(new Error('down'))
    const deliver = run(() => useDeliveredCursor(WS)).result
    const type = run(() => useSendTyping(WS)).result
    deliver('c-1', 3)
    type('c-1', true)
    await idle()
    expect(delivered).toHaveBeenCalledWith(WS, 'c-1', 3)
    expect(typing).toHaveBeenCalledWith(WS, 'c-1', true)
  })

  it('send nothing without a workspace', async () => {
    signedInto('t-acme')
    const delivered = vi.spyOn(api, 'setDeliveredCursor').mockResolvedValue(undefined as never)
    const typing = vi.spyOn(api, 'sendTyping').mockResolvedValue(undefined as never)
    run(() => useDeliveredCursor(null)).result('c-1', 3)
    run(() => useSendTyping(undefined)).result('c-1', false)
    await idle()
    expect(delivered).not.toHaveBeenCalled()
    expect(typing).not.toHaveBeenCalled()
  })
})

describe('the heartbeat of the tab', () => {
  it('starts once the agent is enrolled in a tenant, and says goodbye when the page is left', async () => {
    signedInto('t-acme')
    const beat = vi.spyOn(api, 'heartbeat').mockResolvedValue({ leaseExpiresAt: 1 } as never)
    const end = vi.spyOn(api, 'endSession').mockResolvedValue(undefined as never)
    const { wrapper } = run(() => useAgentHeartbeat(true))
    await vi.waitFor(() => expect(beat).toHaveBeenCalledWith(clientSessionId()))
    wrapper.unmount()
    await vi.waitFor(() => expect(end).toHaveBeenCalledWith(clientSessionId()))
  })

  it('stays quiet when the person is not an agent', async () => {
    signedInto('t-acme')
    const beat = vi.spyOn(api, 'heartbeat').mockResolvedValue({ leaseExpiresAt: 1 } as never)
    run(() => useAgentHeartbeat(false))
    await idle(50)
    expect(beat).not.toHaveBeenCalled()
  })
})
