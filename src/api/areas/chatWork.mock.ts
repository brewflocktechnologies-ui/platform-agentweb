import { ApiError } from '../errors'
import { chatState, type ChatState } from '../mock/chatWorld'
import type { MockEnv, MockWorld } from '../mock/world'
import type { ChatAgent, ChatAssignment, ChatConversation, ChatMessage } from './chatTypes'
import { MESSAGE_LIMIT, type ChatWorkApi } from './chatWork'
import { LOCAL_ENDPOINT, publishLocal } from '../mock/localBus'

/** The demo customer answers this long after the agent's first reply in "Cannot sign in". */
export const CUSTOMER_REPLY_MS = 3_000
/** Before that, the customer's page receives the reply, reads it and starts typing. */
export const CUSTOMER_DELIVERED_MS = 1_000
export const CUSTOMER_READ_MS = 1_600
export const CUSTOMER_TYPING_MS = 1_800

/** The customer's side of a message: its page received it (`delivered`) or showed it (`read`). For the demo and tests. */
export function customerReceipt(
  env: MockEnv,
  world: MockWorld,
  workspaceId: string,
  conversationId: string,
  kind: 'read' | 'delivered',
  seq: number,
): void {
  const c = chatState(env, world, workspaceId).conversations.find((x) => x.id === conversationId)
  if (!c) return
  const next = Math.min(seq, c.lastMessageSeq)
  if (kind === 'read') c.peerLastReadSeq = Math.max(c.peerLastReadSeq, next)
  c.peerLastDeliveredSeq = Math.max(c.peerLastDeliveredSeq, next)
  c.version++
  publishLocal({
    eventId: env.nextId('evt'),
    type: 'receipt.updated',
    conversationId,
    seq: next,
    kind,
  })
}

/** The demo customer starts or stops typing. */
export function customerTyping(env: MockEnv, conversationId: string, typing: boolean): void {
  publishLocal({ eventId: env.nextId('evt'), type: 'typing', conversationId, typing })
}
const LEASE_MS = 45_000

const refuse = (status: number, message: string, code: string) =>
  new ApiError(status, message, code)

/** A message from the customer, as if they typed it in the widget. For the demo and the tests. */
export function customerSays(
  env: MockEnv,
  world: MockWorld,
  workspaceId: string,
  conversationId: string,
  body: string,
): ChatMessage {
  const state = chatState(env, world, workspaceId)
  const conversation = state.conversations.find((c) => c.id === conversationId)
  if (!conversation) throw refuse(404, 'No such conversation', 'CHAT_NOT_FOUND')
  const list = state.messages.get(conversationId) ?? []
  const message: ChatMessage = {
    id: env.nextId('message'),
    conversationId,
    seq: conversation.lastMessageSeq + 1,
    senderType: 'CUSTOMER',
    participantId: conversation.customer?.contactId ?? 'customer',
    clientMessageId: env.nextId('client-message'),
    body,
    createdAt: env.now(),
  }
  state.messages.set(conversationId, [...list, message])
  conversation.lastMessageSeq = message.seq
  conversation.lastMessageAt = message.createdAt
  conversation.version++
  publishLocal({
    eventId: `evt-${message.id}`,
    type: 'message.created',
    conversationId,
    seq: message.seq,
    messageId: message.id,
  })
  return message
}

/** The chatWork part of the mock; its state is `chatState(world, workspaceId)` from `../mock/chatWorld`. */
export function createChatWorkMock(env: MockEnv, world: MockWorld): ChatWorkApi {
  const me = () => world.me.id
  /** Conversations whose demo customer has been given their automatic reply. */
  const replied = new Set<string>()

  function agentOf(state: ChatState): ChatAgent {
    const agent = state.agents.find((a) => a.userId === me())
    if (!agent) throw refuse(404, 'You are not an agent of this workspace', 'CHAT_NOT_FOUND')
    return agent
  }
  const workspaceFor = (workspaceId?: string) => {
    if (!workspaceId) throw refuse(404, 'No workspace', 'CHAT_NOT_FOUND')
    return workspaceId
  }
  function conversationOf(state: ChatState, id: string): ChatConversation {
    const found = state.conversations.find((c) => c.id === id)
    if (!found) throw refuse(404, 'No such conversation', 'CHAT_NOT_FOUND')
    return found
  }
  function assignmentOf(state: ChatState, id: string): ChatAssignment {
    const found = state.assignments.find((a) => a.id === id && a.agentUserId === me())
    if (!found) throw refuse(404, 'No such offer', 'CHAT_NOT_FOUND')
    return found
  }
  /** An offer not answered by `offerExpiresAt` is gone: the conversation goes back to waiting. */
  function expire(state: ChatState) {
    for (const a of state.assignments) {
      if (a.status !== 'OFFERED' || a.offerExpiresAt === null || a.offerExpiresAt > env.now())
        continue
      a.status = 'EXPIRED'
      a.releasedAt = env.now()
      const agent = state.agents.find((x) => x.userId === a.agentUserId)
      if (agent) agent.reservedCount = Math.max(0, agent.reservedCount - 1)
      const c = state.conversations.find((x) => x.id === a.conversationId)
      if (c && c.handlingState === 'OFFERED') c.handlingState = 'QUEUED'
    }
  }
  function activate(state: ChatState, a: ChatAssignment) {
    const c = conversationOf(state, a.conversationId)
    c.handlingState = 'HUMAN_ACTIVE'
    c.assignedAgentUserId = a.agentUserId
    c.version++
    const entry = state.queue.find((e) => e.id === a.queueEntryId)
    if (entry) entry.status = 'ASSIGNED'
    a.status = 'ACTIVE'
    a.offerExpiresAt = null
    a.acceptedAt = env.now()
  }
  /** The conversation is the caller's to work in: assigned to them. */
  function mineOf(state: ChatState, id: string): ChatConversation {
    const c = conversationOf(state, id)
    if (c.assignedAgentUserId !== me())
      throw refuse(403, 'Not assigned to you', 'CHAT_NOT_ASSIGNED')
    return c
  }
  function release(state: ChatState, conversationId: string, status: ChatAssignment['status']) {
    const a = state.assignments.find(
      (x) => x.conversationId === conversationId && x.status === 'ACTIVE',
    )
    if (a) {
      a.status = status
      a.releasedAt = env.now()
    }
    const agent = state.agents.find((x) => x.userId === me())
    if (agent) agent.activeCount = Math.max(0, agent.activeCount - 1)
  }
  const ws = (workspaceId: string) => chatState(env, world, workspaceId)

  return {
    getMyAgent: async (workspaceId) => env.reply(agentOf(ws(workspaceFor(workspaceId)))),
    async setMyStatus(status, workspaceId) {
      const agent = agentOf(ws(workspaceFor(workspaceId)))
      agent.status = status
      return env.reply(agent)
    },
    // The mock has no server: its pass points at the in-page bus that customerSays publishes to.
    // (The real call knows the agent from the token alone; the mock has no workspace here, so it always answers.)
    async getRealtimeToken() {
      return env.reply({
        token: 'mock',
        expiresAt: env.now() + 300_000,
        channels: [],
        endpoint: LOCAL_ENDPOINT,
      })
    },
    async heartbeat(clientSessionId) {
      return env.reply({ clientSessionId, leaseExpiresAt: env.now() + LEASE_MS })
    },
    endSession: async () => env.reply(undefined),
    async listMyOffers(workspaceId) {
      const state = ws(workspaceFor(workspaceId))
      agentOf(state)
      expire(state)
      return env.reply(
        state.assignments.filter((a) => a.status === 'OFFERED' && a.agentUserId === me()),
      )
    },
    async listMyConversations(workspaceId) {
      const state = ws(workspaceFor(workspaceId))
      agentOf(state)
      expire(state)
      return env.reply(state.conversations.filter((c) => c.assignedAgentUserId === me()))
    },
    async acceptOffer(workspaceId, id) {
      const state = ws(workspaceId)
      expire(state)
      const a = assignmentOf(state, id)
      if (a.status === 'ACTIVE') return env.reply(a)
      if (a.status === 'EXPIRED') throw refuse(409, 'The offer expired.', 'CHAT_OFFER_EXPIRED')
      if (a.status !== 'OFFERED') {
        throw refuse(409, 'This offer was already answered.', 'CHAT_ASSIGNMENT_STATE_CONFLICT')
      }
      const agent = agentOf(state)
      if (agent.status !== 'AVAILABLE') {
        throw refuse(409, 'Set yourself available first.', 'CHAT_AGENT_NOT_ELIGIBLE')
      }
      agent.reservedCount = Math.max(0, agent.reservedCount - 1)
      agent.activeCount++
      activate(state, a)
      return env.reply(a)
    },
    async declineOffer(workspaceId, id) {
      const state = ws(workspaceId)
      expire(state)
      const a = assignmentOf(state, id)
      if (a.status === 'DECLINED') return env.reply(a)
      if (a.status === 'EXPIRED') throw refuse(409, 'The offer expired.', 'CHAT_OFFER_EXPIRED')
      if (a.status !== 'OFFERED') {
        throw refuse(409, 'This offer was already answered.', 'CHAT_ASSIGNMENT_STATE_CONFLICT')
      }
      a.status = 'DECLINED'
      a.releasedAt = env.now()
      const agent = agentOf(state)
      agent.reservedCount = Math.max(0, agent.reservedCount - 1)
      const c = conversationOf(state, a.conversationId)
      c.handlingState = 'QUEUED'
      const entry = state.queue.find((e) => e.id === a.queueEntryId)
      if (entry) entry.attemptCount++
      return env.reply(a)
    },
    async listInboxesForAgent(workspaceId) {
      return env.reply(ws(workspaceId).inboxes)
    },
    async listQueue(workspaceId, inboxId) {
      const state = ws(workspaceId)
      expire(state)
      const waiting = state.queue
        .filter((e) => {
          const c = state.conversations.find((x) => x.id === e.conversationId)
          return e.inboxId === inboxId && e.status === 'WAITING' && c?.handlingState === 'QUEUED'
        })
        .sort((a, b) => a.queuedAt - b.queuedAt)
      return env.reply(waiting)
    },
    async claimEntry(workspaceId, entryId) {
      const state = ws(workspaceId)
      expire(state)
      const entry = state.queue.find((e) => e.id === entryId)
      if (!entry) throw refuse(404, 'No such queue entry', 'CHAT_NOT_FOUND')
      const c = conversationOf(state, entry.conversationId)
      const mine = state.assignments.find(
        (a) => a.queueEntryId === entryId && a.agentUserId === me() && a.status === 'ACTIVE',
      )
      if (mine) return env.reply(mine) // repeating it changes nothing
      const agent = agentOf(state)
      if (entry.status !== 'WAITING' || c.handlingState !== 'QUEUED') {
        throw refuse(409, 'Someone else already took this one.', 'CHAT_QUEUE_ENTRY_NOT_WAITING')
      }
      if (agent.status !== 'AVAILABLE') {
        throw refuse(409, 'Set yourself available first.', 'CHAT_AGENT_NOT_ELIGIBLE')
      }
      if (agent.activeCount + agent.reservedCount >= agent.maxConcurrent) {
        throw refuse(409, 'No free slot.', 'CHAT_CAPACITY_UNAVAILABLE')
      }
      const a: ChatAssignment = {
        id: env.nextId('assignment'),
        workspaceId,
        inboxId: c.inboxId,
        conversationId: c.id,
        queueEntryId: entry.id,
        agentUserId: me(),
        status: 'OFFERED',
        source: 'MANUAL_PICK',
        offeredAt: env.now(),
        offerExpiresAt: null,
        acceptedAt: null,
        releasedAt: null,
        subject: c.subject,
        customerDisplayName: c.customer?.displayName ?? null,
      }
      state.assignments.push(a)
      activate(state, a)
      agent.activeCount++
      return env.reply(a)
    },
    async getConversation(workspaceId, id) {
      return env.reply(conversationOf(ws(workspaceId), id))
    },
    async listChatMessages(workspaceId, id, options = {}) {
      const state = ws(workspaceId)
      const c = conversationOf(state, id)
      const wasMine = state.assignments.some(
        (a) => a.conversationId === id && a.agentUserId === me(),
      )
      if (c.assignedAgentUserId !== me() && !wasMine) {
        throw refuse(403, 'Not allowed', 'CHAT_FORBIDDEN')
      }
      const all = state.messages.get(id) ?? []
      const { afterSeq, beforeSeq = Infinity } = options
      const upTo = all.filter((m) => m.seq < beforeSeq)
      const items =
        afterSeq === undefined
          ? upTo.slice(-MESSAGE_LIMIT)
          : all.filter((m) => m.seq > afterSeq).slice(0, MESSAGE_LIMIT)
      const last = items.at(-1)?.seq ?? 0
      const hasMore = afterSeq === undefined ? upTo.length > items.length : last < c.lastMessageSeq
      return env.reply({ items, lastMessageSeq: c.lastMessageSeq, hasMore })
    },
    async sendChatMessage(workspaceId, id, { clientMessageId, body }) {
      const state = ws(workspaceId)
      const c = mineOf(state, id)
      const list = state.messages.get(id) ?? []
      const same = list.find((m) => m.clientMessageId === clientMessageId)
      if (same) {
        if (same.body !== body) {
          throw refuse(
            409,
            'That message id was used for a different message.',
            'CHAT_IDEMPOTENCY_CONFLICT',
          )
        }
        return env.reply(same)
      }
      if (c.lifecycle === 'CLOSED') {
        throw refuse(409, 'The conversation is closed.', 'CHAT_CONVERSATION_CLOSED')
      }
      if (!body.trim()) throw refuse(400, 'The message is empty.', 'CHAT_BAD_REQUEST')
      if (new TextEncoder().encode(body).length > 8192) {
        throw refuse(413, 'A message can be at most 8192 bytes.', 'CHAT_MESSAGE_TOO_LARGE')
      }
      const message: ChatMessage = {
        id: env.nextId('message'),
        conversationId: id,
        seq: c.lastMessageSeq + 1,
        senderType: 'AGENT',
        participantId: me(),
        clientMessageId,
        body,
        createdAt: env.now(),
      }
      state.messages.set(id, [...list, message])
      c.lastMessageSeq = message.seq
      c.lastMessageAt = message.createdAt
      c.myLastReadSeq = message.seq
      c.version++
      // The demo customer of "Cannot sign in" answers once, a few seconds after the first reply.
      if (c.subject === 'Cannot sign in' && !replied.has(id)) {
        replied.add(id)
        const open = () => c.lifecycle === 'OPEN'
        const seq = message.seq
        setTimeout(
          () => open() && customerReceipt(env, world, workspaceId, id, 'delivered', seq),
          CUSTOMER_DELIVERED_MS,
        )
        setTimeout(
          () => open() && customerReceipt(env, world, workspaceId, id, 'read', seq),
          CUSTOMER_READ_MS,
        )
        setTimeout(() => open() && customerTyping(env, id, true), CUSTOMER_TYPING_MS)
        setTimeout(() => {
          if (!open()) return
          customerTyping(env, id, false)
          customerSays(env, world, workspaceId, id, 'That worked, thank you!')
        }, CUSTOMER_REPLY_MS)
      }
      return env.reply(message)
    },
    async setReadCursor(workspaceId, id, lastReadSeq) {
      const c = conversationOf(ws(workspaceId), id)
      if (lastReadSeq > c.lastMessageSeq || lastReadSeq < 0) {
        throw refuse(422, 'There is no such message yet.', 'CHAT_CURSOR_OUT_OF_RANGE')
      }
      c.myLastReadSeq = Math.max(c.myLastReadSeq, lastReadSeq)
      return env.reply(undefined)
    },
    async setDeliveredCursor(workspaceId, id, lastDeliveredSeq) {
      const state = ws(workspaceId)
      const c = conversationOf(state, id)
      if (lastDeliveredSeq > c.lastMessageSeq || lastDeliveredSeq < 0) {
        throw refuse(422, 'There is no such message yet.', 'CHAT_CURSOR_OUT_OF_RANGE')
      }
      const seq = Math.max(state.delivered.get(id) ?? 0, lastDeliveredSeq)
      state.delivered.set(id, seq)
      state.calls.delivered.push({ conversationId: id, seq: lastDeliveredSeq })
      return env.reply({ conversationId: id, lastDeliveredSeq: seq })
    },
    async sendTyping(workspaceId, id, typing) {
      const state = ws(workspaceId)
      mineOf(state, id)
      state.calls.typing.push({ conversationId: id, typing })
      return env.reply(undefined)
    },
    async closeConversation(workspaceId, id) {
      const state = ws(workspaceId)
      const c = mineOf(state, id)
      if (c.lifecycle === 'OPEN') {
        c.lifecycle = 'CLOSED'
        c.closedAt = env.now()
        c.closeReason = 'AGENT_CLOSED'
        c.version++
        release(state, id, 'RELEASED')
      }
      return env.reply(c)
    },
    async transferConversation(workspaceId, id, toInboxId) {
      const state = ws(workspaceId)
      const c = mineOf(state, id)
      if (c.lifecycle === 'CLOSED') {
        throw refuse(409, 'The conversation is closed.', 'CHAT_CONVERSATION_CLOSED')
      }
      const target = state.inboxes.find((i) => i.id === toInboxId)
      if (!target || target.status !== 'ACTIVE' || target.id === c.inboxId) {
        throw refuse(422, 'That inbox is not available.', 'CHAT_INBOX_NOT_AVAILABLE')
      }
      release(state, id, 'RELEASED')
      c.inboxId = target.id
      c.handlingState = 'QUEUED'
      c.assignedAgentUserId = null
      c.version++
      state.queue.push({
        id: env.nextId('queue-entry'),
        conversationId: id,
        inboxId: target.id,
        status: 'WAITING',
        queuedAt: env.now(),
        attemptCount: 0,
        subject: c.subject,
        customerDisplayName: c.customer?.displayName ?? null,
      })
      return env.reply(c)
    },
  }
}
