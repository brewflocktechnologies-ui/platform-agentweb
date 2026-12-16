import { ApiError } from '../errors'
import { chatState } from '../mock/chatWorld'
import type { MockEnv, MockWorld } from '../mock/world'
import type { ChatSuperviseApi } from './chatSupervise'
import { MESSAGE_LIMIT } from './chatWork'
import type { ChatConversation } from './chatTypes'

const NOT_FOUND = () => new ApiError(404, 'No such conversation', 'CHAT_NOT_FOUND')

/** The supervisor part of the mock; its state is `chatState(env, world, workspaceId)` from `../mock/chatWorld`. */
export function createChatSuperviseMock(env: MockEnv, world: MockWorld): ChatSuperviseApi {
  /** In the mock a tenant member is an ordinary workspace member: no supervising (the workspace context says so too). */
  const needSupervise = () => {
    if (world.tenant().role === 'MEMBER')
      throw new ApiError(403, 'You are not allowed to do this in this workspace.', 'CHAT_FORBIDDEN')
  }
  const stateOf = (ws: string) => {
    needSupervise()
    return chatState(env, world, ws)
  }
  const find = (ws: string, id: string) => {
    const s = stateOf(ws)
    const found = s.conversations.find((c) => c.id === id)
    if (!found) throw NOT_FOUND()
    return { s, found }
  }
  const sortKey = (c: ChatConversation) => c.lastMessageAt ?? c.createdAt
  /** Gives a freed slot back to the agent who held it. */
  const release = (s: ReturnType<typeof chatState>, c: ChatConversation) => {
    for (const a of s.assignments) {
      if (a.conversationId !== c.id || (a.status !== 'ACTIVE' && a.status !== 'OFFERED')) continue
      const agent = s.agents.find((x) => x.userId === a.agentUserId)
      if (agent && a.status === 'ACTIVE') agent.activeCount = Math.max(0, agent.activeCount - 1)
      if (agent && a.status === 'OFFERED')
        agent.reservedCount = Math.max(0, agent.reservedCount - 1)
      a.status = 'RELEASED'
      a.releasedAt = env.now()
    }
    s.queue = s.queue.filter((q) => q.conversationId !== c.id)
  }

  return {
    listWorkspaceConversations: async (ws, filter = {}) => {
      const s = stateOf(ws)
      const limit = Math.min(100, Math.max(1, filter.limit ?? 50))
      const sorted = s.conversations
        .filter((c) => !filter.lifecycle || c.lifecycle === filter.lifecycle)
        .filter((c) => !filter.inboxId || c.inboxId === filter.inboxId)
        .sort((a, b) => sortKey(b) - sortKey(a))
      let start = 0
      if (filter.beforeId) {
        const at = sorted.findIndex((c) => c.id === filter.beforeId)
        if (at < 0) throw NOT_FOUND()
        start = at + 1
      }
      const items = sorted.slice(start, start + limit).map((c) => structuredClone(c))
      return env.reply({
        items,
        nextBeforeId: items.length >= limit ? items[items.length - 1]!.id : null,
      })
    },
    getSupervisedConversation: async (ws, id) => env.reply(structuredClone(find(ws, id).found)),
    listSupervisedMessages: async (ws, id, { beforeSeq = Infinity } = {}) => {
      const { s, found } = find(ws, id)
      const upTo = (s.messages.get(id) ?? []).filter((m) => m.seq < beforeSeq)
      const items = structuredClone(upTo.sort((a, b) => a.seq - b.seq).slice(-MESSAGE_LIMIT))
      const hasMore = upTo.length > items.length
      return env.reply({ items, lastMessageSeq: found.lastMessageSeq, hasMore })
    },
    superviseClose: async (ws, id) => {
      const { s, found } = find(ws, id)
      if (found.lifecycle === 'OPEN') {
        release(s, found)
        Object.assign(found, {
          lifecycle: 'CLOSED',
          handlingState: 'UNASSIGNED',
          closeReason: 'SUPERVISOR_CLOSED',
          closedAt: env.now(),
          version: found.version + 1,
        })
      }
      return env.reply(structuredClone(found))
    },
    superviseTransfer: async (ws, id, toInboxId) => {
      const { s, found } = find(ws, id)
      if (found.lifecycle === 'CLOSED')
        throw new ApiError(409, 'The conversation is closed.', 'CHAT_CONVERSATION_CLOSED')
      const target = s.inboxes.find((i) => i.id === toInboxId)
      if (!target || target.status !== 'ACTIVE' || target.id === found.inboxId)
        throw new ApiError(422, 'That inbox is not available.', 'CHAT_INBOX_NOT_AVAILABLE')
      release(s, found)
      s.queue.push({
        id: env.nextId('queue-entry'),
        conversationId: found.id,
        inboxId: target.id,
        status: 'WAITING',
        queuedAt: env.now(),
        attemptCount: 0,
        subject: found.subject,
        customerDisplayName: found.customer?.displayName ?? null,
      })
      Object.assign(found, {
        inboxId: target.id,
        handlingState: 'QUEUED',
        assignedAgentUserId: null,
        version: found.version + 1,
      })
      return env.reply(structuredClone(found))
    },
    listSupervisedAgents: async (ws) => env.reply(structuredClone(stateOf(ws).agents)),
    listSupervisedInboxes: async (ws) =>
      env.reply(structuredClone(chatState(env, world, ws).inboxes)),
  }
}
