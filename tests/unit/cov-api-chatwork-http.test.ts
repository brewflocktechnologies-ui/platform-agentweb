import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setActiveTenant } from '@/api/context'
import { MESSAGE_LIMIT, createChatWorkHttp } from '@/api/areas/chatWork'
import { createHttpCore } from '@/api/httpCore'

const T = '2026-01-01T12:00:00Z'
const MS = Date.parse(T)

type Reply = { status?: number; body?: unknown; raw?: string }

function client(reply: Reply = {}) {
  const fetcher = vi.fn(async () =>
    reply.raw !== undefined
      ? new Response(reply.raw, { status: reply.status ?? 200 })
      : Response.json(reply.body ?? {}, { status: reply.status ?? 200 }),
  )
  const api = createChatWorkHttp(
    createHttpCore({
      bffBase: '/bff',
      onUnauthorized: () => undefined,
      fetcher: fetcher as unknown as typeof fetch,
    }),
  )
  const sent = () => {
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
    return { url, init, headers: init.headers as Record<string, string> }
  }
  return { api, fetcher, sent }
}

const rawConversation = (over: Record<string, unknown> = {}) => ({
  id: 'c-1',
  workspaceId: 'w-1',
  inboxId: 'i-1',
  lifecycle: 'OPEN',
  handlingState: 'HUMAN_ACTIVE',
  lastMessageSeq: 2,
  myLastReadSeq: 1,
  version: 3,
  lastMessageAt: T,
  createdAt: T,
  closedAt: null,
  ...over,
})
const rawAssignment = (over: Record<string, unknown> = {}) => ({
  id: 'a-1',
  workspaceId: 'w-1',
  inboxId: 'i-1',
  conversationId: 'c-1',
  queueEntryId: 'q-1',
  agentUserId: 'u-1',
  status: 'OFFERED',
  source: 'AUTO',
  offeredAt: T,
  offerExpiresAt: T,
  acceptedAt: null,
  releasedAt: null,
  ...over,
})

beforeEach(() => setActiveTenant('t-acme'))
afterEach(() => setActiveTenant(null))

describe('chat work over HTTP', () => {
  it('turns a conversation’s dates into epoch milliseconds and defaults what the server leaves out', async () => {
    const { api, sent } = client({ body: rawConversation() })
    const c = await api.getConversation('w 1', 'c/1')
    expect(sent().url).toBe('/bff/api/v1/chat/workspaces/w%201/conversations/c%2F1')
    expect(sent().headers['X-Tenant-ID']).toBe('t-acme')
    expect(c).toMatchObject({
      subject: null,
      peerLastReadSeq: 0,
      peerLastDeliveredSeq: 0,
      customer: null,
      assignedAgentUserId: null,
      closeReason: null,
      lastMessageAt: MS,
      createdAt: MS,
      closedAt: null,
    })
  })

  it('keeps what the server sends for those fields', async () => {
    const { api } = client({
      body: rawConversation({
        subject: 'Hi',
        peerLastReadSeq: 2,
        peerLastDeliveredSeq: 2,
        customer: { contactId: 'k', displayName: 'Kim' },
        assignedAgentUserId: 'u-1',
        closeReason: 'AGENT_CLOSED',
        lastMessageAt: null,
        closedAt: T,
      }),
    })
    expect(await api.getConversation('w', 'c')).toMatchObject({
      subject: 'Hi',
      peerLastReadSeq: 2,
      peerLastDeliveredSeq: 2,
      customer: { contactId: 'k', displayName: 'Kim' },
      assignedAgentUserId: 'u-1',
      closeReason: 'AGENT_CLOSED',
      lastMessageAt: null,
      closedAt: MS,
    })
  })

  it('reads the realtime pass, the agent, the status and the heartbeat', async () => {
    const token = client({
      body: { token: 't', channels: ['c'], endpoint: 'wss://x', expiresAt: T },
    })
    expect(await token.api.getRealtimeToken()).toMatchObject({ token: 't', expiresAt: MS })
    expect(token.sent().url).toBe('/bff/api/v1/chat/agents/me/realtime/token')
    expect(token.sent().init.method).toBe('POST')

    const me = client({ body: { userId: 'u-1', status: 'AVAILABLE' } })
    expect(await me.api.getMyAgent()).toMatchObject({ userId: 'u-1' })
    expect(me.sent().url).toBe('/bff/api/v1/chat/agents/me')

    const status = client({ body: { userId: 'u-1', status: 'AWAY' } })
    await status.api.setMyStatus('AWAY')
    expect(status.sent().init.method).toBe('PUT')
    expect(status.sent().url).toBe('/bff/api/v1/chat/agents/me/status')
    expect(JSON.parse(status.sent().init.body as string)).toEqual({ status: 'AWAY' })

    const beat = client({ body: { clientSessionId: 's 1', leaseExpiresAt: T } })
    expect(await beat.api.heartbeat('s 1')).toEqual({ clientSessionId: 's 1', leaseExpiresAt: MS })
    expect(beat.sent().url).toBe('/bff/api/v1/chat/agents/me/sessions/s%201')
  })

  it('ends a session and ignores the empty answer the server gives', async () => {
    const ok = client({ raw: '', status: 200 })
    await expect(ok.api.endSession('s-1')).resolves.toBeUndefined()
    expect(ok.sent().init.method).toBe('DELETE')
    const refused = client({ status: 500, body: { detail: 'boom' } })
    await expect(refused.api.endSession('s-1')).resolves.toBeUndefined()
  })

  it('lists offers and conversations of the agent', async () => {
    const offers = client({ body: { items: [rawAssignment()] } })
    expect(await offers.api.listMyOffers()).toEqual([
      expect.objectContaining({
        subject: null,
        customerDisplayName: null,
        offeredAt: MS,
        offerExpiresAt: MS,
        acceptedAt: null,
        releasedAt: null,
      }),
    ])
    expect(offers.sent().url).toBe('/bff/api/v1/chat/agents/me/offers')
    const conversations = client({ body: { items: [rawConversation()] } })
    expect((await conversations.api.listMyConversations())[0]?.id).toBe('c-1')
    expect(conversations.sent().url).toBe('/bff/api/v1/chat/agents/me/conversations')
  })

  it('accepts, declines and claims, returning dated assignments', async () => {
    const accept = client({
      body: rawAssignment({
        status: 'ACTIVE',
        acceptedAt: T,
        offerExpiresAt: null,
        subject: 'S',
        customerDisplayName: 'K',
      }),
    })
    expect(await accept.api.acceptOffer('w', 'a 1')).toMatchObject({
      status: 'ACTIVE',
      acceptedAt: MS,
      offerExpiresAt: null,
      subject: 'S',
      customerDisplayName: 'K',
    })
    expect(accept.sent().url).toBe('/bff/api/v1/chat/workspaces/w/assignments/a%201/accept')
    const decline = client({ body: rawAssignment({ status: 'DECLINED' }) })
    expect((await decline.api.declineOffer('w', 'a-1')).status).toBe('DECLINED')
    expect(decline.sent().url).toMatch(/\/assignments\/a-1\/decline$/)
    const claim = client({ body: rawAssignment() })
    await claim.api.claimEntry('w', 'q 1')
    expect(claim.sent().url).toBe('/bff/api/v1/chat/workspaces/w/queue-entries/q%201/claim')
  })

  it('lists inboxes and the queue of an inbox', async () => {
    const inboxes = client({ body: { items: [{ id: 'i-1', code: 'general' }] } })
    expect(await inboxes.api.listInboxesForAgent('w')).toEqual([{ id: 'i-1', code: 'general' }])
    expect(inboxes.sent().url).toBe('/bff/api/v1/chat/workspaces/w/inboxes')
    const queue = client({
      body: {
        items: [
          {
            id: 'q-1',
            conversationId: 'c-1',
            inboxId: 'i-1',
            status: 'WAITING',
            queuedAt: T,
            attemptCount: 0,
          },
        ],
      },
    })
    expect(await queue.api.listQueue('w', 'i/1')).toEqual([
      expect.objectContaining({ queuedAt: MS, subject: null, customerDisplayName: null }),
    ])
    expect(queue.sent().url).toBe('/bff/api/v1/chat/workspaces/w/inboxes/i%2F1/queue')
  })

  it('lists messages with the page size and the direction asked for', async () => {
    const body = {
      items: [
        {
          id: 'm-1',
          conversationId: 'c',
          seq: 1,
          senderType: 'AGENT',
          participantId: 'u',
          clientMessageId: 'x',
          body: 'Hi',
          createdAt: T,
        },
      ],
      lastMessageSeq: 1,
      hasMore: false,
    }
    const latest = client({ body })
    const page = await latest.api.listChatMessages('w', 'c')
    expect(page).toMatchObject({ lastMessageSeq: 1, hasMore: false })
    expect(page.items[0]?.createdAt).toBe(MS)
    expect(latest.sent().url).toBe(
      `/bff/api/v1/chat/workspaces/w/conversations/c/messages?limit=${MESSAGE_LIMIT}`,
    )
    const after = client({ body })
    await after.api.listChatMessages('w', 'c', { afterSeq: 4 })
    expect(after.sent().url).toContain('afterSeq=4')
    const before = client({ body })
    await before.api.listChatMessages('w', 'c', { beforeSeq: 9 })
    expect(before.sent().url).toContain('beforeSeq=9')
  })

  it('sends a message and the cursors', async () => {
    const send = client({
      body: {
        id: 'm',
        conversationId: 'c',
        seq: 2,
        senderType: 'AGENT',
        participantId: 'u',
        clientMessageId: 'x',
        body: 'Yo',
        createdAt: T,
      },
    })
    const message = await send.api.sendChatMessage('w', 'c', { clientMessageId: 'x', body: 'Yo' })
    expect(message.createdAt).toBe(MS)
    expect(send.sent().init.method).toBe('POST')
    expect(JSON.parse(send.sent().init.body as string)).toEqual({
      clientMessageId: 'x',
      body: 'Yo',
    })

    const read = client({ body: {} })
    await expect(read.api.setReadCursor('w', 'c', 2)).resolves.toBeUndefined()
    expect(read.sent().url).toMatch(/\/conversations\/c\/read-cursor$/)
    expect(JSON.parse(read.sent().init.body as string)).toEqual({ lastReadSeq: 2 })

    const delivered = client({ body: { conversationId: 'c', lastDeliveredSeq: 2 } })
    expect(await delivered.api.setDeliveredCursor('w', 'c', 2)).toEqual({
      conversationId: 'c',
      lastDeliveredSeq: 2,
    })
    expect(delivered.sent().url).toMatch(/\/conversations\/c\/delivered-cursor$/)
  })

  it('sends typing, tolerating only the empty 204 answer', async () => {
    const empty = client({ raw: '' })
    await expect(empty.api.sendTyping('w', 'c', true)).resolves.toBeUndefined()
    expect(empty.sent().url).toMatch(/\/conversations\/c\/typing$/)
    expect(JSON.parse(empty.sent().init.body as string)).toEqual({ typing: true })
    const refused = client({ status: 403, body: { detail: 'No', code: 'CHAT_NOT_ASSIGNED' } })
    await expect(refused.api.sendTyping('w', 'c', false)).rejects.toMatchObject({
      status: 403,
      code: 'CHAT_NOT_ASSIGNED',
    })
  })

  it('closes and transfers a conversation', async () => {
    const close = client({ body: rawConversation({ lifecycle: 'CLOSED', closedAt: T }) })
    expect(await close.api.closeConversation('w', 'c')).toMatchObject({
      lifecycle: 'CLOSED',
      closedAt: MS,
    })
    expect(close.sent().url).toMatch(/\/conversations\/c\/close$/)
    const transfer = client({ body: rawConversation() })
    await transfer.api.transferConversation('w', 'c', 'i-2')
    expect(transfer.sent().url).toMatch(/\/conversations\/c\/transfer$/)
    expect(JSON.parse(transfer.sent().init.body as string)).toEqual({ toInboxId: 'i-2' })
  })

  it('needs a selected tenant', async () => {
    setActiveTenant(null)
    const { api, fetcher } = client()
    await expect(api.getMyAgent()).rejects.toMatchObject({ status: 400 })
    expect(fetcher).not.toHaveBeenCalled()
  })
})
