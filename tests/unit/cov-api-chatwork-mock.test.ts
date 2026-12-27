import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setActiveTenant } from '@/api/context'
import { ApiError } from '@/api'
import {
  CUSTOMER_REPLY_MS,
  createChatWorkMock,
  customerReceipt,
  customerSays,
  customerTyping,
} from '@/api/areas/chatWork.mock'
import { MESSAGE_LIMIT } from '@/api/areas/chatWork'
import { chatState } from '@/api/mock/chatWorld'
import { listenLocal } from '@/api/mock/localBus'
import { createWorld, type MockEnv } from '@/api/mock/world'

const WS = 'w-1'

function setup() {
  const clock = { now: Date.UTC(2026, 0, 1, 12) }
  let sequence = 0
  const env: MockEnv = {
    startedAt: clock.now,
    now: () => clock.now,
    reply: async (value) => value,
    nextId: (prefix) => `${prefix}-${++sequence}`,
  }
  const world = createWorld(env)
  const api = createChatWorkMock(env, world)
  const state = chatState(env, world, WS)
  const [active, offered, queued, closed] = state.conversations as [
    (typeof state.conversations)[number],
    (typeof state.conversations)[number],
    (typeof state.conversations)[number],
    (typeof state.conversations)[number],
  ]
  return { clock, env, world, api, state, active, offered, queued, closed }
}

const refusal = (status: number, code?: string) =>
  expect.objectContaining({ name: 'ApiError', status, code })

beforeEach(() => setActiveTenant('t-acme'))
afterEach(() => {
  setActiveTenant(null)
  vi.useRealTimers()
})

describe('customer side helpers', () => {
  it('publishes receipts, clamped to the last message, and ignores unknown conversations', () => {
    const { env, world, active } = setup()
    const events: unknown[] = []
    const stop = listenLocal((e) => events.push(e))
    customerReceipt(env, world, WS, 'nope', 'read', 1)
    expect(events).toEqual([])

    customerReceipt(env, world, WS, active.id, 'delivered', 99)
    expect(active.peerLastDeliveredSeq).toBe(active.lastMessageSeq)
    expect(active.peerLastReadSeq).toBe(0)

    customerReceipt(env, world, WS, active.id, 'read', 2)
    expect(active.peerLastReadSeq).toBe(2)
    // a lower seq never moves a cursor back
    customerReceipt(env, world, WS, active.id, 'read', 1)
    expect(active.peerLastReadSeq).toBe(2)
    expect(active.peerLastDeliveredSeq).toBe(3)
    expect(events).toHaveLength(3)
    expect(events[1]).toMatchObject({ type: 'receipt.updated', kind: 'read', seq: 2 })
    stop()
  })

  it('publishes typing', () => {
    const { env, active } = setup()
    const events: unknown[] = []
    const stop = listenLocal((e) => events.push(e))
    customerTyping(env, active.id, true)
    stop()
    expect(events).toEqual([
      expect.objectContaining({ type: 'typing', conversationId: active.id, typing: true }),
    ])
  })

  it('adds a customer message and refuses an unknown conversation', () => {
    const { env, world, state, active, queued } = setup()
    expect(() => customerSays(env, world, WS, 'nope', 'hi')).toThrow(ApiError)
    const message = customerSays(env, world, WS, active.id, 'More please')
    expect(message).toMatchObject({ seq: 4, senderType: 'CUSTOMER', body: 'More please' })
    expect(message.participantId).toBe(active.customer?.contactId)
    expect(active.lastMessageSeq).toBe(4)
    expect(state.messages.get(active.id)).toHaveLength(4)

    // no customer record, and no message list yet
    queued.customer = null
    state.messages.delete(queued.id)
    const anon = customerSays(env, world, WS, queued.id, 'hello')
    expect(anon.participantId).toBe('customer')
    expect(state.messages.get(queued.id)).toEqual([anon])
  })
})

describe('the signed-in agent', () => {
  it('needs a workspace and enrolment', async () => {
    const { api, state } = setup()
    await expect(api.getMyAgent()).rejects.toEqual(refusal(404, 'CHAT_NOT_FOUND'))
    await expect(api.setMyStatus('AWAY')).rejects.toEqual(refusal(404, 'CHAT_NOT_FOUND'))
    expect((await api.getMyAgent(WS)).userId).toBe('u-alex')
    state.agents.splice(0, 1)
    await expect(api.getMyAgent(WS)).rejects.toEqual(refusal(404, 'CHAT_NOT_FOUND'))
    await expect(api.listMyOffers(WS)).rejects.toEqual(refusal(404, 'CHAT_NOT_FOUND'))
  })

  it('changes status, gets a mock realtime pass, heartbeats and ends a session', async () => {
    const { api, clock } = setup()
    expect((await api.setMyStatus('AWAY', WS)).status).toBe('AWAY')
    expect((await api.getMyAgent(WS)).status).toBe('AWAY')
    const token = await api.getRealtimeToken()
    expect(token).toMatchObject({ token: 'mock', channels: [], endpoint: 'local:mock' })
    expect(token.expiresAt).toBe(clock.now + 300_000)
    expect(await api.heartbeat('tab-1')).toEqual({
      clientSessionId: 'tab-1',
      leaseExpiresAt: clock.now + 45_000,
    })
    expect(await api.endSession('tab-1')).toBeUndefined()
  })

  it('lists its offers and conversations, and lets an unanswered offer expire', async () => {
    const { api, clock, state, active, offered } = setup()
    expect((await api.listMyOffers(WS)).map((a) => a.conversationId)).toEqual([offered.id])
    expect((await api.listMyConversations(WS)).map((c) => c.id)).toEqual([
      active.id,
      state.conversations[3]!.id,
    ])

    clock.now += 31_000
    expect(await api.listMyOffers(WS)).toEqual([])
    const agent = state.agents[0]!
    expect(state.assignments[1]).toMatchObject({ status: 'EXPIRED', releasedAt: clock.now })
    expect(agent.reservedCount).toBe(0)
    expect(offered.handlingState).toBe('QUEUED')
    // expiring again changes nothing
    await api.listMyConversations(WS)
    expect(agent.reservedCount).toBe(0)
  })

  it('expires an offer even when the agent or conversation is gone, and skips ones without a deadline', async () => {
    const { api, clock, state, offered } = setup()
    const offer = state.assignments[1]!
    state.agents.splice(1, 1) // another agent: unrelated
    offer.agentUserId = 'u-ghost'
    state.assignments.push({ ...offer, id: 'a-open', agentUserId: 'u-alex', offerExpiresAt: null })
    offered.handlingState = 'HUMAN_ACTIVE'
    clock.now += 60_000
    await api.listMyOffers(WS)
    expect(offer.status).toBe('EXPIRED')
    expect(offered.handlingState).toBe('HUMAN_ACTIVE')
    expect(state.assignments.at(-1)?.status).toBe('OFFERED')

    const second = setup()
    second.clock.now += 60_000
    second.state.conversations.splice(1, 1)
    await second.api.listMyOffers(WS)
    expect(second.state.assignments[1]?.status).toBe('EXPIRED')
  })
})

describe('offers', () => {
  it('accepts an offer, and repeating it changes nothing', async () => {
    const { api, state, offered } = setup()
    const offer = state.assignments[1]!
    const accepted = await api.acceptOffer(WS, offer.id)
    expect(accepted).toMatchObject({ status: 'ACTIVE', offerExpiresAt: null })
    expect(offered).toMatchObject({ handlingState: 'HUMAN_ACTIVE', assignedAgentUserId: 'u-alex' })
    expect(state.queue[0]?.status).toBe('ASSIGNED')
    expect(state.agents[0]).toMatchObject({ activeCount: 2, reservedCount: 0 })
    expect(await api.acceptOffer(WS, offer.id)).toBe(accepted)
    expect(state.agents[0]?.activeCount).toBe(2)
  })

  it('refuses to accept an unknown, expired, answered or unavailable offer', async () => {
    const { api, clock, state } = setup()
    const offer = state.assignments[1]!
    await expect(api.acceptOffer(WS, 'nope')).rejects.toEqual(refusal(404, 'CHAT_NOT_FOUND'))
    state.agents[0]!.status = 'AWAY'
    await expect(api.acceptOffer(WS, offer.id)).rejects.toEqual(
      refusal(409, 'CHAT_AGENT_NOT_ELIGIBLE'),
    )
    offer.status = 'DECLINED'
    await expect(api.acceptOffer(WS, offer.id)).rejects.toEqual(
      refusal(409, 'CHAT_ASSIGNMENT_STATE_CONFLICT'),
    )
    offer.status = 'OFFERED'
    clock.now += 31_000
    await expect(api.acceptOffer(WS, offer.id)).rejects.toEqual(refusal(409, 'CHAT_OFFER_EXPIRED'))
  })

  it('declines an offer, puts the conversation back in the queue and counts the attempt', async () => {
    const { api, state, offered } = setup()
    const offer = state.assignments[1]!
    const declined = await api.declineOffer(WS, offer.id)
    expect(declined.status).toBe('DECLINED')
    expect(offered.handlingState).toBe('QUEUED')
    expect(state.queue[0]?.attemptCount).toBe(1)
    expect(state.agents[0]?.reservedCount).toBe(0)
    expect(await api.declineOffer(WS, offer.id)).toBe(declined)
    expect(state.queue[0]?.attemptCount).toBe(1)
  })

  it('refuses to decline an expired or already accepted offer', async () => {
    const { api, clock, state } = setup()
    await expect(api.declineOffer(WS, state.assignments[0]!.id)).rejects.toEqual(
      refusal(409, 'CHAT_ASSIGNMENT_STATE_CONFLICT'),
    )
    clock.now += 31_000
    await expect(api.declineOffer(WS, state.assignments[1]!.id)).rejects.toEqual(
      refusal(409, 'CHAT_OFFER_EXPIRED'),
    )
  })

  it('declines when the queue entry is gone', async () => {
    const { api, state } = setup()
    state.queue.splice(0, 1)
    expect((await api.declineOffer(WS, state.assignments[1]!.id)).status).toBe('DECLINED')
  })
})

describe('inboxes and the queue', () => {
  it('lists inboxes and the waiting conversations of one inbox, oldest first', async () => {
    const { api, state, queued } = setup()
    expect((await api.listInboxesForAgent(WS)).map((i) => i.code)).toEqual(['general', 'billing'])
    const general = state.inboxes[0]!
    const older = { ...state.queue[1]!, id: 'q-old', queuedAt: 1 }
    state.queue.push(older)
    expect((await api.listQueue(WS, general.id)).map((e) => e.id)).toEqual([
      'q-old',
      state.queue[1]!.id,
    ])
    // an entry whose conversation is missing is not waiting for anyone
    state.queue[1]!.conversationId = 'gone'
    expect((await api.listQueue(WS, general.id)).map((e) => e.id)).toEqual(['q-old'])
    expect(queued.handlingState).toBe('QUEUED')
    expect(await api.listQueue(WS, state.inboxes[1]!.id)).toEqual([])
  })

  it('claims a waiting conversation straight into the agent’s work', async () => {
    const { api, state, queued } = setup()
    const entry = state.queue[1]!
    const claimed = await api.claimEntry(WS, entry.id)
    expect(claimed).toMatchObject({
      status: 'ACTIVE',
      source: 'MANUAL_PICK',
      queueEntryId: entry.id,
      customerDisplayName: 'Tess Prospect',
    })
    expect(queued).toMatchObject({ handlingState: 'HUMAN_ACTIVE', assignedAgentUserId: 'u-alex' })
    expect(entry.status).toBe('ASSIGNED')
    expect(state.agents[0]?.activeCount).toBe(2)
    expect(await api.claimEntry(WS, entry.id)).toBe(claimed)
    expect(state.agents[0]?.activeCount).toBe(2)
  })

  it('claims a conversation that has no customer name', async () => {
    const { api, state, queued } = setup()
    queued.customer = null
    expect((await api.claimEntry(WS, state.queue[1]!.id)).customerDisplayName).toBeNull()
  })

  it('refuses a claim that cannot be made', async () => {
    const { api, state, queued } = setup()
    const entry = state.queue[1]!
    await expect(api.claimEntry(WS, 'nope')).rejects.toEqual(refusal(404, 'CHAT_NOT_FOUND'))

    entry.conversationId = 'gone'
    await expect(api.claimEntry(WS, entry.id)).rejects.toEqual(refusal(404, 'CHAT_NOT_FOUND'))
    entry.conversationId = queued.id

    entry.status = 'ASSIGNED'
    await expect(api.claimEntry(WS, entry.id)).rejects.toEqual(
      refusal(409, 'CHAT_QUEUE_ENTRY_NOT_WAITING'),
    )
    entry.status = 'WAITING'
    queued.handlingState = 'OFFERED'
    await expect(api.claimEntry(WS, entry.id)).rejects.toEqual(
      refusal(409, 'CHAT_QUEUE_ENTRY_NOT_WAITING'),
    )
    queued.handlingState = 'QUEUED'

    state.agents[0]!.status = 'AWAY'
    await expect(api.claimEntry(WS, entry.id)).rejects.toEqual(
      refusal(409, 'CHAT_AGENT_NOT_ELIGIBLE'),
    )
    state.agents[0]!.status = 'AVAILABLE'
    state.agents[0]!.maxConcurrent = 2
    await expect(api.claimEntry(WS, entry.id)).rejects.toEqual(
      refusal(409, 'CHAT_CAPACITY_UNAVAILABLE'),
    )
  })
})

describe('reading a conversation', () => {
  it('gets a conversation or says there is none', async () => {
    const { api, active } = setup()
    expect((await api.getConversation(WS, active.id)).subject).toBe('Cannot sign in')
    await expect(api.getConversation(WS, 'nope')).rejects.toEqual(refusal(404, 'CHAT_NOT_FOUND'))
  })

  it('pages messages: latest, after a seq and before a seq', async () => {
    const { api, state, active } = setup()
    const latest = await api.listChatMessages(WS, active.id)
    expect(latest.items.map((m) => m.seq)).toEqual([1, 2, 3])
    expect(latest).toMatchObject({ lastMessageSeq: 3, hasMore: false })
    const after = await api.listChatMessages(WS, active.id, { afterSeq: 1 })
    expect(after.items.map((m) => m.seq)).toEqual([2, 3])
    expect(after.hasMore).toBe(false)
    const before = await api.listChatMessages(WS, active.id, { beforeSeq: 3 })
    expect(before.items.map((m) => m.seq)).toEqual([1, 2])

    // more than one page
    const base = state.messages.get(active.id)![0]!
    const many = Array.from({ length: MESSAGE_LIMIT + 20 }, (_, i) => ({
      ...base,
      id: `m-${i}`,
      seq: i + 1,
    }))
    state.messages.set(active.id, many)
    active.lastMessageSeq = many.length
    const page = await api.listChatMessages(WS, active.id)
    expect(page.items).toHaveLength(MESSAGE_LIMIT)
    expect(page.items[0]?.seq).toBe(21)
    expect(page.hasMore).toBe(true)
    const next = await api.listChatMessages(WS, active.id, { afterSeq: 0 })
    expect(next.items).toHaveLength(MESSAGE_LIMIT)
    expect(next.hasMore).toBe(true)
    const tail = await api.listChatMessages(WS, active.id, { afterSeq: MESSAGE_LIMIT })
    expect(tail.hasMore).toBe(false)
  })

  it('reads a conversation with no messages, and one the agent once held', async () => {
    const { api, state, active, offered, queued } = setup()
    state.messages.delete(active.id)
    expect(await api.listChatMessages(WS, active.id)).toEqual({
      items: [],
      lastMessageSeq: 3,
      hasMore: false,
    })
    // offered to the agent counts as having been theirs
    expect((await api.listChatMessages(WS, offered.id)).items).toHaveLength(1)
    await expect(api.listChatMessages(WS, queued.id)).rejects.toEqual(
      refusal(403, 'CHAT_FORBIDDEN'),
    )
    await expect(api.listChatMessages(WS, 'nope')).rejects.toEqual(refusal(404, 'CHAT_NOT_FOUND'))
  })
})

describe('sending messages', () => {
  const input = (body: string, clientMessageId = 'c-1') => ({ clientMessageId, body })

  it('appends an agent message and is idempotent on the client message id', async () => {
    const { api, state, active } = setup()
    state.messages.delete(active.id)
    const sent = await api.sendChatMessage(WS, active.id, input('Hello'))
    expect(sent).toMatchObject({
      seq: 4,
      senderType: 'AGENT',
      participantId: 'u-alex',
      body: 'Hello',
    })
    expect(active).toMatchObject({ lastMessageSeq: 4, myLastReadSeq: 4, version: 2 })
    expect(await api.sendChatMessage(WS, active.id, input('Hello'))).toBe(sent)
    expect(active.lastMessageSeq).toBe(4)
    await expect(api.sendChatMessage(WS, active.id, input('Different'))).rejects.toEqual(
      refusal(409, 'CHAT_IDEMPOTENCY_CONFLICT'),
    )
  })

  it('refuses a message that is not allowed', async () => {
    const { api, closed, queued, active } = setup()
    await expect(api.sendChatMessage(WS, queued.id, input('x'))).rejects.toEqual(
      refusal(403, 'CHAT_NOT_ASSIGNED'),
    )
    await expect(api.sendChatMessage(WS, 'nope', input('x'))).rejects.toEqual(
      refusal(404, 'CHAT_NOT_FOUND'),
    )
    await expect(api.sendChatMessage(WS, closed.id, input('x'))).rejects.toEqual(
      refusal(409, 'CHAT_CONVERSATION_CLOSED'),
    )
    await expect(api.sendChatMessage(WS, active.id, input('   '))).rejects.toEqual(
      refusal(400, 'CHAT_BAD_REQUEST'),
    )
    await expect(api.sendChatMessage(WS, active.id, input('é'.repeat(4097)))).rejects.toEqual(
      refusal(413, 'CHAT_MESSAGE_TOO_LARGE'),
    )
    expect((await api.sendChatMessage(WS, active.id, input('a'.repeat(8192)))).seq).toBe(4)
  })

  it('has the demo customer of "Cannot sign in" answer once, after the first reply', async () => {
    vi.useFakeTimers()
    const { api, active, state } = setup()
    const events: Array<{ type: string; kind?: string; typing?: boolean }> = []
    const stop = listenLocal((e) => events.push(e as (typeof events)[number]))

    await api.sendChatMessage(WS, active.id, input('Try resetting it'))
    await api.sendChatMessage(WS, active.id, input('Did it work?', 'c-2'))
    expect(events).toEqual([])
    vi.advanceTimersByTime(CUSTOMER_REPLY_MS)
    stop()

    expect(events.map((e) => e.type)).toEqual([
      'receipt.updated',
      'receipt.updated',
      'typing',
      'typing',
      'message.created',
    ])
    expect(events.filter((e) => e.type === 'receipt.updated').map((e) => e.kind)).toEqual([
      'delivered',
      'read',
    ])
    expect(events.filter((e) => e.type === 'typing').map((e) => e.typing)).toEqual([true, false])
    const bodies = state.messages.get(active.id)!.map((m) => m.body)
    expect(bodies.filter((b) => b === 'That worked, thank you!')).toHaveLength(1)
    expect(active.peerLastReadSeq).toBe(4)
  })

  it('stays silent when the conversation is closed before the customer answers', async () => {
    vi.useFakeTimers()
    const { api, active } = setup()
    const events: unknown[] = []
    const stop = listenLocal((e) => events.push(e))
    await api.sendChatMessage(WS, active.id, input('Hello'))
    await api.closeConversation(WS, active.id)
    vi.advanceTimersByTime(CUSTOMER_REPLY_MS + 1_000)
    stop()
    expect(events).toEqual([])
  })

  it('does not trigger the demo customer in other conversations', async () => {
    vi.useFakeTimers()
    const { api, active, state } = setup()
    active.subject = 'Something else'
    await api.sendChatMessage(WS, active.id, input('Hello'))
    vi.advanceTimersByTime(CUSTOMER_REPLY_MS + 1_000)
    expect(state.messages.get(active.id)).toHaveLength(4)
  })
})

describe('cursors and typing', () => {
  it('moves the read cursor forward only and refuses one beyond the last message', async () => {
    const { api, active } = setup()
    await api.setReadCursor(WS, active.id, 2)
    expect(active.myLastReadSeq).toBe(2)
    await api.setReadCursor(WS, active.id, 1)
    expect(active.myLastReadSeq).toBe(2)
    await expect(api.setReadCursor(WS, active.id, 4)).rejects.toEqual(
      refusal(422, 'CHAT_CURSOR_OUT_OF_RANGE'),
    )
    await expect(api.setReadCursor(WS, active.id, -1)).rejects.toEqual(
      refusal(422, 'CHAT_CURSOR_OUT_OF_RANGE'),
    )
    await expect(api.setReadCursor(WS, 'nope', 1)).rejects.toEqual(refusal(404, 'CHAT_NOT_FOUND'))
  })

  it('keeps the delivered cursor and records what the browser reported', async () => {
    const { api, state, active } = setup()
    expect(await api.setDeliveredCursor(WS, active.id, 2)).toEqual({
      conversationId: active.id,
      lastDeliveredSeq: 2,
    })
    expect((await api.setDeliveredCursor(WS, active.id, 1)).lastDeliveredSeq).toBe(2)
    expect(state.calls.delivered).toEqual([
      { conversationId: active.id, seq: 2 },
      { conversationId: active.id, seq: 1 },
    ])
    await expect(api.setDeliveredCursor(WS, active.id, 9)).rejects.toEqual(
      refusal(422, 'CHAT_CURSOR_OUT_OF_RANGE'),
    )
    await expect(api.setDeliveredCursor(WS, active.id, -1)).rejects.toEqual(
      refusal(422, 'CHAT_CURSOR_OUT_OF_RANGE'),
    )
  })

  it('records typing only for a conversation assigned to the agent', async () => {
    const { api, state, active, queued } = setup()
    await api.sendTyping(WS, active.id, true)
    expect(state.calls.typing).toEqual([{ conversationId: active.id, typing: true }])
    await expect(api.sendTyping(WS, queued.id, true)).rejects.toEqual(
      refusal(403, 'CHAT_NOT_ASSIGNED'),
    )
  })
})

describe('closing and transferring', () => {
  it('closes an open conversation once and frees the agent’s slot', async () => {
    const { api, clock, state, active } = setup()
    const closed = await api.closeConversation(WS, active.id)
    expect(closed).toMatchObject({
      lifecycle: 'CLOSED',
      closeReason: 'AGENT_CLOSED',
      closedAt: clock.now,
      version: 2,
    })
    expect(state.assignments[0]).toMatchObject({ status: 'RELEASED', releasedAt: clock.now })
    expect(state.agents[0]?.activeCount).toBe(0)
    await api.closeConversation(WS, active.id)
    expect(active.version).toBe(2)
  })

  it('closes when there is no active assignment or no agent record', async () => {
    const { api, state, active } = setup()
    state.assignments.length = 0
    state.agents.length = 0
    expect((await api.closeConversation(WS, active.id)).lifecycle).toBe('CLOSED')
  })

  it('transfers to another active inbox and queues the conversation there', async () => {
    const { api, state, active } = setup()
    const billing = state.inboxes[1]!
    const moved = await api.transferConversation(WS, active.id, billing.id)
    expect(moved).toMatchObject({
      inboxId: billing.id,
      handlingState: 'QUEUED',
      assignedAgentUserId: null,
    })
    expect(state.queue.at(-1)).toMatchObject({
      conversationId: active.id,
      inboxId: billing.id,
      status: 'WAITING',
      customerDisplayName: 'Vera Visitor',
    })
    expect(state.assignments[0]?.status).toBe('RELEASED')
  })

  it('transfers a conversation that has no customer name', async () => {
    const { api, state, active } = setup()
    active.customer = null
    await api.transferConversation(WS, active.id, state.inboxes[1]!.id)
    expect(state.queue.at(-1)?.customerDisplayName).toBeNull()
  })

  it('refuses a transfer to a closed conversation or an unavailable inbox', async () => {
    const { api, state, active, closed } = setup()
    const billing = state.inboxes[1]!
    await expect(api.transferConversation(WS, closed.id, billing.id)).rejects.toEqual(
      refusal(409, 'CHAT_CONVERSATION_CLOSED'),
    )
    await expect(api.transferConversation(WS, active.id, 'nope')).rejects.toEqual(
      refusal(422, 'CHAT_INBOX_NOT_AVAILABLE'),
    )
    await expect(api.transferConversation(WS, active.id, active.inboxId)).rejects.toEqual(
      refusal(422, 'CHAT_INBOX_NOT_AVAILABLE'),
    )
    billing.status = 'INACTIVE' as typeof billing.status
    await expect(api.transferConversation(WS, active.id, billing.id)).rejects.toEqual(
      refusal(422, 'CHAT_INBOX_NOT_AVAILABLE'),
    )
    expect(active.handlingState).toBe('HUMAN_ACTIVE')
  })
})
