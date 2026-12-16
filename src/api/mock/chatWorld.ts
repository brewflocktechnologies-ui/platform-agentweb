import type {
  ChatAgent,
  ChatAssignment,
  ChatConversation,
  ChatInbox,
  ChatMessage,
  ChatQueueEntry,
  ChatSite,
} from '../areas/chatTypes'
import type { MockEnv, MockWorld } from './world'

/** Everything the chat mock keeps for one workspace of the selected tenant. */
export interface ChatState {
  inboxes: ChatInbox[]
  sites: ChatSite[]
  /** Enrolled agents; the signed-in person is `world.me.id`. */
  agents: ChatAgent[]
  conversations: ChatConversation[]
  messages: Map<string, ChatMessage[]>
  assignments: ChatAssignment[]
  queue: ChatQueueEntry[]
  /** What the agent's browser reported, so tests can see it (the real server keeps cursors and publishes events). */
  calls: {
    typing: Array<{ conversationId: string; typing: boolean }>
    delivered: Array<{ conversationId: string; seq: number }>
  }
  /** The signed-in agent's own delivered cursor per conversation. */
  delivered: Map<string, number>
}

/**
 * The chat state of a workspace in the selected tenant, created on first use with a small demo: two inboxes, a
 * widget site, two agents (the signed-in person is one), and four conversations: one open with the signed-in agent,
 * one offered to them, one waiting in the queue and one closed. The setup and work areas both read and change it, so
 * what is set up is what the agent works with.
 */
export function chatState(env: MockEnv, world: MockWorld, workspaceId: string): ChatState {
  return world.scoped(`chat:${workspaceId}`, () => {
    const ago = (minutes: number) => env.now() - minutes * 60_000
    const me = world.me.id
    const other = world.users.find((u) => u.id !== me)!.id
    const inboxes: ChatInbox[] = [
      { id: env.nextId('inbox'), workspaceId, code: 'general', name: 'General', status: 'ACTIVE' },
      { id: env.nextId('inbox'), workspaceId, code: 'billing', name: 'Billing', status: 'ACTIVE' },
    ]
    const [general, billing] = inboxes as [ChatInbox, ChatInbox]
    const sites: ChatSite[] = [
      {
        id: env.nextId('site'),
        workspaceId,
        inboxId: general.id,
        name: 'Help centre',
        publicKey: 'wk_' + workspaceId.slice(0, 8).padEnd(8, '0') + 'demo',
        allowedOrigins: ['https://help.example.test'],
        allowAnonymous: true,
        enabled: true,
      },
    ]
    const agents: ChatAgent[] = [
      {
        userId: me,
        status: 'AVAILABLE',
        maxConcurrent: 3,
        activeCount: 1,
        reservedCount: 1,
        connected: true,
        inboxIds: [general.id, billing.id],
      },
      {
        userId: other,
        status: 'AWAY',
        maxConcurrent: 2,
        activeCount: 0,
        reservedCount: 0,
        connected: false,
        inboxIds: [general.id],
      },
    ]
    const conversation = (
      subject: string,
      customer: string,
      inboxId: string,
      state: ChatConversation['handlingState'],
      lifecycle: ChatConversation['lifecycle'],
      minutes: number,
      seq: number,
      assigned: string | null,
    ): ChatConversation => ({
      id: env.nextId('conversation'),
      workspaceId,
      inboxId,
      lifecycle,
      handlingState: state,
      subject,
      lastMessageSeq: seq,
      lastMessageAt: ago(minutes),
      createdAt: ago(minutes + 20),
      closedAt: lifecycle === 'CLOSED' ? ago(minutes) : null,
      closeReason: lifecycle === 'CLOSED' ? 'AGENT_CLOSED' : null,
      myLastReadSeq: 0,
      peerLastReadSeq: 0,
      peerLastDeliveredSeq: 0,
      version: 1,
      customer: { contactId: env.nextId('contact'), displayName: customer },
      assignedAgentUserId: assigned,
    })
    const active = conversation(
      'Cannot sign in',
      'Vera Visitor',
      general.id,
      'HUMAN_ACTIVE',
      'OPEN',
      2,
      3,
      me,
    )
    const offered = conversation(
      'Refund for order 1042',
      'Omar Customer',
      billing.id,
      'OFFERED',
      'OPEN',
      1,
      1,
      null,
    )
    const queued = conversation(
      'How do I export my data?',
      'Tess Prospect',
      general.id,
      'QUEUED',
      'OPEN',
      6,
      1,
      null,
    )
    const closed = conversation(
      'Thanks, solved',
      'Cal Caller',
      general.id,
      'UNASSIGNED',
      'CLOSED',
      90,
      2,
      me,
    )
    const message = (
      c: ChatConversation,
      seq: number,
      sender: 'CUSTOMER' | 'AGENT',
      body: string,
      minutes: number,
    ): ChatMessage => ({
      id: env.nextId('message'),
      conversationId: c.id,
      seq,
      senderType: sender,
      participantId: sender === 'AGENT' ? me : c.customer!.contactId,
      clientMessageId: env.nextId('client-message'),
      body,
      createdAt: ago(minutes),
    })
    const messages = new Map<string, ChatMessage[]>([
      [
        active.id,
        [
          message(active, 1, 'CUSTOMER', 'Hi, I cannot sign in to my account.', 12),
          message(active, 2, 'AGENT', 'Hello Vera, let me look into it.', 8),
          message(active, 3, 'CUSTOMER', 'It says my password is wrong.', 2),
        ],
      ],
      [offered.id, [message(offered, 1, 'CUSTOMER', 'I would like a refund for order 1042.', 1)]],
      [queued.id, [message(queued, 1, 'CUSTOMER', 'How do I export my data?', 6)]],
      [
        closed.id,
        [
          message(closed, 1, 'CUSTOMER', 'Thanks, solved!', 91),
          message(closed, 2, 'AGENT', 'Glad to help.', 90),
        ],
      ],
    ])
    const entry = (c: ChatConversation): ChatQueueEntry => ({
      id: env.nextId('queue-entry'),
      conversationId: c.id,
      inboxId: c.inboxId,
      status: 'WAITING',
      queuedAt: c.createdAt,
      attemptCount: 0,
      subject: c.subject,
      customerDisplayName: c.customer?.displayName ?? null,
    })
    const offeredEntry = entry(offered)
    const assignment = (
      c: ChatConversation,
      status: ChatAssignment['status'],
      queueEntryId: string,
    ): ChatAssignment => ({
      id: env.nextId('assignment'),
      workspaceId,
      inboxId: c.inboxId,
      conversationId: c.id,
      queueEntryId,
      agentUserId: me,
      status,
      source: 'AUTO',
      offeredAt: ago(1),
      offerExpiresAt: status === 'OFFERED' ? env.now() + 30_000 : null,
      acceptedAt: status === 'ACTIVE' ? ago(8) : null,
      releasedAt: null,
      subject: c.subject,
      customerDisplayName: c.customer?.displayName ?? null,
    })
    return {
      inboxes,
      sites,
      agents,
      conversations: [active, offered, queued, closed],
      messages,
      assignments: [
        assignment(active, 'ACTIVE', env.nextId('queue-entry')),
        assignment(offered, 'OFFERED', offeredEntry.id),
      ],
      queue: [offeredEntry, entry(queued)],
      calls: { typing: [], delivered: [] },
      delivered: new Map(),
    }
  })
}
