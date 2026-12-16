import { at, type HttpCore } from '../httpCore'
import { MESSAGE_LIMIT } from './chatWork'
import type {
  ChatAgent,
  ChatCloseReason,
  ChatConversation,
  ChatInbox,
  ChatLifecycle,
  ChatMessage,
  ChatMessagePage,
} from './chatTypes'

/** One page of the workspace's conversations, newest message first. */
export interface SupervisedConversationPage {
  items: ChatConversation[]
  /** Pass it as `beforeId` for the next page; null when the last page came back short. */
  nextBeforeId: string | null
}

export interface SupervisedFilter {
  lifecycle?: ChatLifecycle
  inboxId?: string
  beforeId?: string
  /** 1 to 100, default 50. */
  limit?: number
}

/** The supervisor part of the `Api`: all conversations of a workspace and its agents (PRODUCTOPS-32 phase 3). */
export interface ChatSuperviseApi {
  /** chat.supervise; 403 CHAT_FORBIDDEN without it. */
  listWorkspaceConversations(
    workspaceId: string,
    filter?: SupervisedFilter,
  ): Promise<SupervisedConversationPage>
  /** 404 CHAT_NOT_FOUND. */
  getSupervisedConversation(workspaceId: string, id: string): Promise<ChatConversation>
  /**
   * The history, ascending; a supervisor may read any conversation of the workspace. The latest page, or with
   * `beforeSeq` the one before it; `hasMore` says there are earlier ones.
   */
  listSupervisedMessages(
    workspaceId: string,
    id: string,
    options?: { beforeSeq?: number },
  ): Promise<ChatMessagePage>
  /** Closing a closed conversation changes nothing. */
  superviseClose(workspaceId: string, id: string): Promise<ChatConversation>
  /** Queues it in another ACTIVE inbox: 422 CHAT_INBOX_NOT_AVAILABLE, 409 CHAT_CONVERSATION_CLOSED. */
  superviseTransfer(workspaceId: string, id: string, toInboxId: string): Promise<ChatConversation>
  /** Every agent of the workspace with their live load (chat.supervise). */
  listSupervisedAgents(workspaceId: string): Promise<ChatAgent[]>
  /** To name the inboxes. */
  listSupervisedInboxes(workspaceId: string): Promise<ChatInbox[]>
}

interface RawConversation extends Omit<
  ChatConversation,
  'lastMessageAt' | 'createdAt' | 'closedAt' | 'closeReason'
> {
  lastMessageAt?: string | null
  createdAt: string
  closedAt?: string | null
  closeReason?: ChatCloseReason | null
}
interface RawMessage extends Omit<ChatMessage, 'createdAt'> {
  createdAt: string
}

const conversationOf = (c: RawConversation): ChatConversation => ({
  ...c,
  subject: c.subject ?? null,
  customer: c.customer ?? null,
  assignedAgentUserId: c.assignedAgentUserId ?? null,
  closeReason: c.closeReason ?? null,
  lastMessageAt: c.lastMessageAt ? at(c.lastMessageAt) : null,
  createdAt: at(c.createdAt),
  closedAt: c.closedAt ? at(c.closedAt) : null,
})

export function createChatSuperviseHttp({ call, query }: HttpCore): ChatSuperviseApi {
  const base = (ws: string) => `/v1/chat/workspaces/${encodeURIComponent(ws)}`
  const one = (ws: string, id: string) => `${base(ws)}/conversations/${encodeURIComponent(id)}`
  return {
    async listWorkspaceConversations(ws, filter = {}) {
      const limit = filter.limit ?? 50
      const raw = await call<{ items: RawConversation[] }>(
        'GET',
        `${base(ws)}/conversations${query({ ...filter, limit })}`,
        { tenant: true },
      )
      const items = raw.items.map(conversationOf)
      return { items, nextBeforeId: items.length >= limit ? items[items.length - 1]!.id : null }
    },
    async getSupervisedConversation(ws, id) {
      return conversationOf(await call<RawConversation>('GET', one(ws, id), { tenant: true }))
    },
    async listSupervisedMessages(ws, id, options = {}) {
      const raw = await call<{ items: RawMessage[]; lastMessageSeq: number; hasMore: boolean }>(
        'GET',
        `${one(ws, id)}/messages${query({ ...options, limit: MESSAGE_LIMIT })}`,
        { tenant: true },
      )
      return { ...raw, items: raw.items.map((m) => ({ ...m, createdAt: at(m.createdAt) })) }
    },
    async superviseClose(ws, id) {
      return conversationOf(
        await call<RawConversation>('POST', `${one(ws, id)}/close`, { tenant: true }),
      )
    },
    async superviseTransfer(ws, id, toInboxId) {
      return conversationOf(
        await call<RawConversation>('POST', `${one(ws, id)}/transfer`, {
          tenant: true,
          body: { toInboxId },
        }),
      )
    },
    async listSupervisedAgents(ws) {
      return (await call<{ items: ChatAgent[] }>('GET', `${base(ws)}/agents`, { tenant: true }))
        .items
    },
    async listSupervisedInboxes(ws) {
      return (await call<{ items: ChatInbox[] }>('GET', `${base(ws)}/inboxes`, { tenant: true }))
        .items
    },
  }
}
