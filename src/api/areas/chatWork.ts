import { at, type HttpCore } from '../httpCore'
import type {
  ChatAgent,
  ChatAgentStatus,
  ChatAssignment,
  ChatConversation,
  ChatInbox,
  ChatMessage,
  ChatMessagePage,
  ChatQueueEntry,
  ChatRealtimeToken,
} from './chatTypes'

/**
 * The agent's work in the chat (PRODUCTOPS-32): their own status and sessions, offers, the conversations they handle,
 * the queues they may claim from, and a thread's messages. All run in the selected tenant.
 *
 * The server knows the caller as an agent from the token alone. The mock keeps its state per workspace, so the
 * methods that have no workspace in their path take an optional `workspaceId` that the HTTP client ignores.
 */
export interface ChatWorkApi {
  /** A 5 minute pass for live updates. 404 when not enrolled, 503 CHAT_REALTIME_UNAVAILABLE when not set up. */
  getRealtimeToken(): Promise<ChatRealtimeToken>
  /** The caller as an agent. 404 CHAT_NOT_FOUND when not enrolled. */
  getMyAgent(workspaceId?: string): Promise<ChatAgent>
  /** Only AVAILABLE gets offers or may claim. */
  setMyStatus(status: ChatAgentStatus, workspaceId?: string): Promise<ChatAgent>
  /** Every 15 s, one `clientSessionId` (a uuid) per browser tab. */
  heartbeat(clientSessionId: string): Promise<{ clientSessionId: string; leaseExpiresAt: number }>
  /** Ends this tab's session; unknown ids are fine. */
  endSession(clientSessionId: string): Promise<void>
  /** Offers not answered yet; `offerExpiresAt` is set. */
  listMyOffers(workspaceId?: string): Promise<ChatAssignment[]>
  /** The conversations the caller accepted. */
  listMyConversations(workspaceId?: string): Promise<ChatConversation[]>
  /** 409 CHAT_OFFER_EXPIRED, CHAT_ASSIGNMENT_STATE_CONFLICT. Repeating it changes nothing. */
  acceptOffer(workspaceId: string, assignmentId: string): Promise<ChatAssignment>
  declineOffer(workspaceId: string, assignmentId: string): Promise<ChatAssignment>
  listInboxesForAgent(workspaceId: string): Promise<ChatInbox[]>
  /** Waiting conversations, oldest first. */
  listQueue(workspaceId: string, inboxId: string): Promise<ChatQueueEntry[]>
  /** 409 CHAT_AGENT_NOT_ELIGIBLE, CHAT_CAPACITY_UNAVAILABLE, CHAT_QUEUE_ENTRY_NOT_WAITING. */
  claimEntry(workspaceId: string, entryId: string): Promise<ChatAssignment>
  getConversation(workspaceId: string, conversationId: string): Promise<ChatConversation>
  /**
   * Ascending by seq. Without options: the latest page. With `afterSeq` or `beforeSeq` (not both): the page after or
   * before that seq. `hasMore` is about the direction asked for (without options: there are earlier ones).
   */
  listChatMessages(
    workspaceId: string,
    conversationId: string,
    options?: { afterSeq?: number; beforeSeq?: number },
  ): Promise<ChatMessagePage>
  /** The assigned agent only. The same `clientMessageId` with the same body returns the same message. */
  sendChatMessage(
    workspaceId: string,
    conversationId: string,
    input: { clientMessageId: string; body: string },
  ): Promise<ChatMessage>
  /** Moves forward only; 422 CHAT_CURSOR_OUT_OF_RANGE beyond the last message. */
  setReadCursor(workspaceId: string, conversationId: string, lastReadSeq: number): Promise<void>
  /** What this dashboard has received. Moves forward only; 422 CHAT_CURSOR_OUT_OF_RANGE beyond the last message. */
  setDeliveredCursor(
    workspaceId: string,
    conversationId: string,
    lastDeliveredSeq: number,
  ): Promise<{ conversationId: string; lastDeliveredSeq: number }>
  /** The agent is (not) typing: ephemeral. 403 CHAT_NOT_ASSIGNED unless assigned; the server answers 204. */
  sendTyping(workspaceId: string, conversationId: string, typing: boolean): Promise<void>
  closeConversation(workspaceId: string, conversationId: string): Promise<ChatConversation>
  /** Queues it in another inbox of the workspace; 422 CHAT_INBOX_NOT_AVAILABLE. */
  transferConversation(
    workspaceId: string,
    conversationId: string,
    toInboxId: string,
  ): Promise<ChatConversation>
}

/** A page of messages is asked for at most this many at a time. */
export const MESSAGE_LIMIT = 100

type Dated<T, K extends keyof T> = Omit<T, K> & { [P in K]: string | null }

type RawConversation = Omit<
  Dated<ChatConversation, 'lastMessageAt' | 'createdAt' | 'closedAt'>,
  'peerLastReadSeq' | 'peerLastDeliveredSeq'
> &
  Partial<Pick<ChatConversation, 'peerLastReadSeq' | 'peerLastDeliveredSeq'>>
type RawMessage = Omit<ChatMessage, 'createdAt'> & { createdAt: string }
type RawQueueEntry = Omit<ChatQueueEntry, 'queuedAt'> & { queuedAt: string }
type RawAssignment = Dated<
  ChatAssignment,
  'offeredAt' | 'offerExpiresAt' | 'acceptedAt' | 'releasedAt'
>

const orNull = (value: string | null | undefined) => (value ? at(value) : null)

const conversationOf = (c: RawConversation): ChatConversation => ({
  ...c,
  subject: c.subject ?? null,
  peerLastReadSeq: c.peerLastReadSeq ?? 0,
  peerLastDeliveredSeq: c.peerLastDeliveredSeq ?? 0,
  customer: c.customer ?? null,
  assignedAgentUserId: c.assignedAgentUserId ?? null,
  closeReason: c.closeReason ?? null,
  lastMessageAt: orNull(c.lastMessageAt),
  createdAt: at(c.createdAt),
  closedAt: orNull(c.closedAt),
})
const messageOf = (m: RawMessage): ChatMessage => ({ ...m, createdAt: at(m.createdAt) })
const entryOf = (e: RawQueueEntry): ChatQueueEntry => ({
  ...e,
  subject: e.subject ?? null,
  customerDisplayName: e.customerDisplayName ?? null,
  queuedAt: at(e.queuedAt),
})
const assignmentOf = (a: RawAssignment): ChatAssignment => ({
  ...a,
  subject: a.subject ?? null,
  customerDisplayName: a.customerDisplayName ?? null,
  offeredAt: at(a.offeredAt),
  offerExpiresAt: orNull(a.offerExpiresAt),
  acceptedAt: orNull(a.acceptedAt),
  releasedAt: orNull(a.releasedAt),
})

export function createChatWorkHttp({ call, query }: HttpCore): ChatWorkApi {
  const enc = encodeURIComponent
  const me = '/v1/chat/agents/me'
  const ws = (workspaceId: string) => `/v1/chat/workspaces/${enc(workspaceId)}`
  const conversation = (workspaceId: string, id: string) =>
    `${ws(workspaceId)}/conversations/${enc(id)}`
  const tenant = { tenant: true } as const
  return {
    async getRealtimeToken() {
      const raw = await call<Omit<ChatRealtimeToken, 'expiresAt'> & { expiresAt: string }>(
        'POST',
        `${me}/realtime/token`,
        tenant,
      )
      return { ...raw, expiresAt: at(raw.expiresAt) }
    },
    getMyAgent: () => call<ChatAgent>('GET', me, tenant),
    setMyStatus: (status) =>
      call<ChatAgent>('PUT', `${me}/status`, { tenant: true, body: { status } }),
    async heartbeat(clientSessionId) {
      const raw = await call<{ clientSessionId: string; leaseExpiresAt: string }>(
        'PUT',
        `${me}/sessions/${enc(clientSessionId)}`,
        tenant,
      )
      return { clientSessionId: raw.clientSessionId, leaseExpiresAt: at(raw.leaseExpiresAt) }
    },
    async endSession(clientSessionId) {
      // ponytail: the server answers 204 with no body and the shared client reads JSON, so that read fails after the
      // call went through. Ending a session is best effort (the lease ends by itself), so the failure is dropped.
      await call('DELETE', `${me}/sessions/${enc(clientSessionId)}`, tenant).catch(() => undefined)
    },
    async listMyOffers() {
      const raw = await call<{ items: RawAssignment[] }>('GET', `${me}/offers`, tenant)
      return raw.items.map(assignmentOf)
    },
    async listMyConversations() {
      const raw = await call<{ items: RawConversation[] }>('GET', `${me}/conversations`, tenant)
      return raw.items.map(conversationOf)
    },
    async acceptOffer(workspaceId, id) {
      return assignmentOf(
        await call<RawAssignment>(
          'POST',
          `${ws(workspaceId)}/assignments/${enc(id)}/accept`,
          tenant,
        ),
      )
    },
    async declineOffer(workspaceId, id) {
      return assignmentOf(
        await call<RawAssignment>(
          'POST',
          `${ws(workspaceId)}/assignments/${enc(id)}/decline`,
          tenant,
        ),
      )
    },
    async listInboxesForAgent(workspaceId) {
      const raw = await call<{ items: ChatInbox[] }>('GET', `${ws(workspaceId)}/inboxes`, tenant)
      return raw.items
    },
    async listQueue(workspaceId, inboxId) {
      const raw = await call<{ items: RawQueueEntry[] }>(
        'GET',
        `${ws(workspaceId)}/inboxes/${enc(inboxId)}/queue`,
        tenant,
      )
      return raw.items.map(entryOf)
    },
    async claimEntry(workspaceId, entryId) {
      return assignmentOf(
        await call<RawAssignment>(
          'POST',
          `${ws(workspaceId)}/queue-entries/${enc(entryId)}/claim`,
          tenant,
        ),
      )
    },
    async getConversation(workspaceId, id) {
      return conversationOf(
        await call<RawConversation>('GET', conversation(workspaceId, id), tenant),
      )
    },
    async listChatMessages(workspaceId, id, options = {}) {
      const raw = await call<{ items: RawMessage[]; lastMessageSeq: number; hasMore: boolean }>(
        'GET',
        `${conversation(workspaceId, id)}/messages${query({ ...options, limit: MESSAGE_LIMIT })}`,
        tenant,
      )
      return { ...raw, items: raw.items.map(messageOf) }
    },
    async sendChatMessage(workspaceId, id, input) {
      return messageOf(
        await call<RawMessage>('POST', `${conversation(workspaceId, id)}/messages`, {
          tenant: true,
          body: input,
        }),
      )
    },
    async setReadCursor(workspaceId, id, lastReadSeq) {
      await call('PUT', `${conversation(workspaceId, id)}/read-cursor`, {
        tenant: true,
        body: { lastReadSeq },
      })
    },
    setDeliveredCursor: (workspaceId, id, lastDeliveredSeq) =>
      call<{ conversationId: string; lastDeliveredSeq: number }>(
        'PUT',
        `${conversation(workspaceId, id)}/delivered-cursor`,
        { tenant: true, body: { lastDeliveredSeq } },
      ),
    async sendTyping(workspaceId, id, typing) {
      // The server answers 204 with no body and the shared client always reads JSON, so that read fails after the
      // call went through (as with endSession): only that failure is dropped; a refusal still throws.
      await call('POST', `${conversation(workspaceId, id)}/typing`, {
        tenant: true,
        body: { typing },
      }).catch((e: unknown) => {
        if (!(e instanceof SyntaxError)) throw e
      })
    },
    async closeConversation(workspaceId, id) {
      return conversationOf(
        await call<RawConversation>('POST', `${conversation(workspaceId, id)}/close`, tenant),
      )
    },
    async transferConversation(workspaceId, id, toInboxId) {
      return conversationOf(
        await call<RawConversation>('POST', `${conversation(workspaceId, id)}/transfer`, {
          tenant: true,
          body: { toInboxId },
        }),
      )
    },
  }
}
